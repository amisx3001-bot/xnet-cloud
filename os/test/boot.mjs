/* Тест Aura OS: реальная загрузка дискеты в эмуляторе v86 (Node, headless).
 * Экран читаем из событий VGA "screen-put-char" (DOM не нужен).
 * Проверяет: баннер, строку загрузчика, команды, клавиатуру и ребут.
 * Запуск: node os/test/boot.mjs   (из корня репозитория)
 */
import url from "node:url";
import path from "node:path";
import { V86 } from "v86";

const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), "../..");
const p = (rel) => path.join(root, rel);

let failed = 0;
function assert(cond, msg) {
    if (cond) console.log("  ok  " + msg);
    else { failed++; console.log("  FAIL " + msg); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* US-раскладка, скан-коды set1 (make-коды; нашему драйверу breaks не нужны) */
const SCAN = {
    a: 0x1e, b: 0x30, c: 0x2e, d: 0x20, e: 0x12, f: 0x21, g: 0x22,
    h: 0x23, i: 0x17, j: 0x24, k: 0x25, l: 0x26, m: 0x32, n: 0x31,
    o: 0x18, p: 0x19, q: 0x10, r: 0x13, s: 0x1f, t: 0x14, u: 0x16,
    v: 0x2f, w: 0x11, x: 0x2d, y: 0x15, z: 0x2c,
    "1": 0x02, "2": 0x03, "3": 0x04, "4": 0x05, "5": 0x06,
    "6": 0x07, "7": 0x08, "8": 0x09, "9": 0x0a, "0": 0x0b,
    " ": 0x39, "\r": 0x1c,
};

function scancodes(str) {
    return [...str].map((ch) => {
        const code = SCAN[ch];
        if (code === undefined) throw new Error("нет скан-кода: " + JSON.stringify(ch));
        return code;
    });
}

console.log("— загрузка Aura OS в v86 —");

/* текстовый экран80×25, пополняется событиями VGA */
const rows = Array.from({ length: 25 }, () => Array(80).fill(" "));
const screen = () => rows.map((r) => r.join("") + "\n").join("");
/* липкий флаг: строка загрузчика появлялась на экране (даже если её стёрли) */
let loaderSeen = false;

const emu = new V86({
    wasm_path: p("vendor/v86/v86.wasm"),
    bios: { url: p("vendor/v86/seabios.bin") },
    vga_bios: { url: p("vendor/v86/vgabios.bin") },
    fda: { url: p("os/aura.flp") },
    boot_order: 0x321,          /* FLOPPY_HARDDISK_CD */
    autostart: true,
    memory_size: 32 * 1024 * 1024,
});

emu.add_listener("screen-put-char", (args) => {
    const [r, c, ch] = args;
    if (r >= 25 || c >= 80) return;
    const s = typeof ch === "number" ? (ch >= 32 && ch < 127 ? String.fromCharCode(ch) : " ") : String(ch);
    rows[r][c] = s;
    if (!loaderSeen && rows[r].join("").includes("loading kernel")) loaderSeen = true;
});

async function waitUntil(check, label, timeoutMs = 40000) {
    const t0 = Date.now();
    for (;;) {
        if (check()) return;
        if (Date.now() - t0 > timeoutMs)
            throw new Error("таймаут: " + label + "\n--- экран ---\n" + screen());
        await sleep(20);
    }
}
async function waitText(needle, timeoutMs = 40000) {
    await waitUntil(() => screen().includes(needle), "ожидание " + JSON.stringify(needle), timeoutMs);
    return screen();
}

const boot = await waitText("aura>");
assert(boot.includes("Aura OS 0.2"), "баннер Aura OS на экране");
assert(boot.includes("aura-kernel"), "строка версии ядра");
assert(boot.includes("type 'help'"), "подсказка запуска");
assert(loaderSeen, "загрузчик печатает прогресс чтения");

console.log("— команды —");
emu.keyboard_send_scancodes(scancodes("about\r"));
const about = await waitText("project: PhoneOS");   /* ждём последнюю строку */
assert(about.includes("x8632-bit"), "about: архитектура");
assert(about.includes("Aura One"), "about: устройство");
assert(about.includes("freestanding C"), "about: без libc");

emu.keyboard_send_scancodes(scancodes("phone\r"));
const phone = await waitText("AURA ONE");
assert(phone.includes("battery"), "phone: батарея");
assert(phone.includes("aura-kernel"), "phone: ядро");

emu.keyboard_send_scancodes(scancodes("contacts\r"));
const contacts = await waitText("Komanda Aura");
assert(contacts.includes("+7 900 123-45-67"), "contacts: номера");

emu.keyboard_send_scancodes(scancodes("sms\r"));
await waitText("human not found");
assert(true, "sms: сообщения");

emu.keyboard_send_scancodes(scancodes("mem\r"));
const mem = await waitText("conventional");
assert(mem.includes("0x10000"), "mem: адрес ядра");

emu.keyboard_send_scancodes(scancodes("time\r"));
const t = await waitText("ticks @100Hz");
assert(t.includes("rtc"), "time: часы RTC");

emu.keyboard_send_scancodes(scancodes("bogus\r"));
await waitText("unknown command: bogus");
assert(true, "неизвестная команда отклонена");

emu.keyboard_send_scancodes(scancodes("theme 7\r"));
await waitText("text color set to 7");
assert(true, "theme: смена цвета");

console.log("— backspace и редактирование —");
emu.keyboard_send_scancodes(scancodes("echo hi"));
emu.keyboard_send_scancodes([0x0e]);            /* Backspace */
emu.keyboard_send_scancodes(scancodes("ello\r"));
await waitText("hello");
assert(true, "backspace исправляет строку");

console.log("— help после всех команд —");
emu.keyboard_send_scancodes(scancodes("help\r"));
const help = await waitText("list commands");
assert(help.includes("reboot"), "help: команда reboot");
assert(help.includes("theme <0-15>"), "help: theme");

console.log("— ребут —");
loaderSeen = false;                             /* ждём строку загрузчика заново */
emu.keyboard_send_scancodes(scancodes("reboot\r"));
await waitUntil(() => loaderSeen, "после reboot появилась строка загрузчика", 30000);
assert(true, "reboot: система перезагрузилась (строка загрузчика)");
const after = await waitText("aura>", 40000);
assert(after.includes("Aura OS 0.2"), "после reboot система загрузилась заново");

try { await emu.destroy(); } catch { /* noop */ }

console.log("");
console.log(failed === 0 ? "ВСЕ ТЕСТЫ ЗАГРУЗКИ ПРОШЛИ ✓" : "ПРОВАЛЕНО: " + failed);
process.exit(failed === 0 ? 0 : 1);
