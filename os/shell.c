/* Aura OS — командная оболочка aura-sh
 * Экранное меню: команда, аргументы, простой редактор строки.
 * Интерфейс на английском: шрифт VGA — CP437, кириллицы в нём нет.
 */
#include "shell.h"
#include "vga.h"
#include "lib.h"
#include "timer.h"
#include "keyboard.h"
#include "io.h"
#include "card.h"

extern char _kernel_end[];

static uint8_t text_fg   = 0x07;    /* серый */
static uint8_t prompt_fg = 0x0A;    /* зелёный приглашение */

/* ---------- вспомогательные ---------- */

static void print2(uint32_t v)
{
    if (v < 10) vga_putc('0');
    vga_putn(v);
}

static uint8_t cmos_in(uint8_t reg)
{
    outb(0x70, reg);
    return inb(0x71);
}

static uint8_t bcd2bin(uint8_t v)
{
    return (uint8_t)((v >> 4) * 10 + (v & 0x0F));
}

/* ---------- команды ---------- */

static void cmd_help(void)
{
    vga_puts(
        "Commands:\n"
        "  help              list commands\n"
        "  clear             clear screen\n"
        "  echo <text>       print text\n"
        "  about             system info\n"
        "  time              uptime + RTC clock\n"
        "  mem               memory map\n"
        "  phone             device status card\n"
        "  contacts          contact list\n"
        "  sms               messages\n"
        "  theme <0-15>      set text color\n"
        "  reboot            restart machine\n");
}

static void cmd_about(void)
{
    vga_set_fg(0x0E);
    vga_puts("Aura OS 0.2 \"Dawn\" - aura-kernel\n");
    vga_set_fg(text_fg);
    vga_puts("built ");
    vga_puts(__DATE__);
    vga_putc(' ');
    vga_puts(__TIME__);
    vga_putc('\n');
    vga_puts("x8632-bit | ring0 | freestanding C | no libc\n");
    vga_puts("device: Aura One (v86 virtual machine)\n");
    vga_puts("project: PhoneOS\n");
}

static void cmd_mem(void)
{
    uint32_t kend = (uint32_t)(uintptr_t)_kernel_end;
    vga_puts("kernel   0x10000 - ");
    vga_putx(kend);
    vga_puts(" (");
    vga_putn(kend - 0x10000);
    vga_puts(" bytes)\n");
    vga_puts("stack    top 0x90000, grows down\n");
    vga_puts("low mem  640 KB conventional\n");
    vga_puts("video    0xB8000, 80x25 text mode\n");
}

static void cmd_time(void)
{
    uint32_t t = timer_ticks();
    uint32_t s = t / 100;

    vga_puts("uptime   ");
    vga_putn(s / 86400);
    vga_putc('d');
    vga_putc(' ');
    print2((s / 3600) % 24);
    vga_putc(':');
    print2((s / 60) % 60);
    vga_putc(':');
    print2(s % 60);
    vga_puts("  (");
    vga_putn(t);
    vga_puts(" ticks @100Hz)\n");

    /* дата/время из CMOS-часов (RTC) */
    for (int i = 0; i < 1000000; i++)
        if (!(cmos_in(0x0A) & 0x80)) break;   /* ждём флаг обновления */
    uint8_t sec = bcd2bin(cmos_in(0x00));
    uint8_t min = bcd2bin(cmos_in(0x02));
    uint8_t hr  = bcd2bin(cmos_in(0x04));
    uint8_t day = bcd2bin(cmos_in(0x07));
    uint8_t mon = bcd2bin(cmos_in(0x08));
    uint8_t yr  = bcd2bin(cmos_in(0x09));

    vga_puts("rtc      ");
    vga_putn(2000 + yr);
    vga_putc('-');
    print2(mon);
    vga_putc('-');
    print2(day);
    vga_putc(' ');
    print2(hr);
    vga_putc(':');
    print2(min);
    vga_putc(':');
    print2(sec);
    vga_putc('\n');
}

static void cmd_phone(void)
{
    vga_set_fg(0x0B);
    for (int i = 0; CARD[i]; i++) {
        vga_puts(CARD[i]);
        vga_putc('\n');
    }
    vga_set_fg(text_fg);
}

static void cmd_contacts(void)
{
    vga_puts(" #  Name            Number\n");
    vga_puts("--  --------------  ---------------\n");
    vga_puts(" 1  Mama            +7 900 123-45-67\n");
    vga_puts(" 2  Komanda Aura    +7 911 000-01-01\n");
    vga_puts(" 3  404             404\n");
}

static void cmd_sms(void)
{
    vga_puts("[1] Mama         \"Eat first!\"         12:03\n");
    vga_puts("[2] Komanda Aura \"Build 0.1 ready\"    09:41\n");
    vga_puts("[3] 404          \"human not found\"    04:04\n");
}

static void cmd_theme(const char *arg)
{
    uint32_t v = 0;
    int ok = (arg && *arg);
    for (const char *p = arg; ok && *p; p++) {
        if (*p < '0' || *p > '9') { ok = 0; break; }
        v = v * 10 + (uint32_t)(*p - '0');
    }
    if (!ok || v > 15) {
        vga_set_fg(0x0C);
        vga_puts("usage: theme <0-15>\n");
        vga_set_fg(text_fg);
        return;
    }
    text_fg = (uint8_t)v;
    vga_set_fg(text_fg);
    vga_puts("text color set to ");
    vga_putn(v);
    vga_putc('\n');
}

static void cmd_reboot(void)
{
    vga_puts("rebooting...\n");
    for (volatile int i = 0; i < 5000000; i++) { }
    outb(0x64, 0xFE);                       /* контроллер клавиатуры: reset */
    /* запасной вариант: triple fault */
    struct { uint16_t limit; uint32_t base; } __attribute__((packed)) z = { 0, 0 };
    __asm__ volatile("lidt %0; int $3" :: "m"(z));
}

/* ---------- разбор и запуск ---------- */

static void run(char *line)
{
    while (*line == ' ') line++;
    char *arg = line;
    while (*arg && *arg != ' ') arg++;
    if (*arg) {
        *arg++ = 0;
        while (*arg == ' ') arg++;
    }

    if (!*line) return;

    if (str_eq(line, "help"))            cmd_help();
    else if (str_eq(line, "clear"))      vga_clear((uint8_t)((prompt_fg << 4) | (text_fg & 0x0F)));
    else if (str_eq(line, "echo"))       { vga_puts(arg); vga_putc('\n'); }
    else if (str_eq(line, "about"))      cmd_about();
    else if (str_eq(line, "time"))       cmd_time();
    else if (str_eq(line, "mem"))        cmd_mem();
    else if (str_eq(line, "phone"))      cmd_phone();
    else if (str_eq(line, "contacts"))   cmd_contacts();
    else if (str_eq(line, "sms"))        cmd_sms();
    else if (str_eq(line, "theme"))      cmd_theme(arg);
    else if (str_eq(line, "reboot"))     cmd_reboot();
    else {
        vga_set_fg(0x0C);
        vga_puts("unknown command: ");
        vga_puts(line);
        vga_puts(" (try 'help')\n");
        vga_set_fg(text_fg);
    }
}

/* ---------- главный цикл ---------- */

void shell_run(void)
{
    char line[64];

    for (;;) {
        vga_set_fg(prompt_fg);
        vga_puts("\naura> ");
        vga_set_fg(text_fg);

        int len = 0;
        for (;;) {
            char c = keyboard_getchar();
            if (c == '\n' || c == '\r') {
                vga_putc('\n');
                line[len] = 0;
                break;
            }
            if (c == '\b') {
                if (len > 0) { len--; vga_putc('\b'); }
                continue;
            }
            if (c >= 32 && c < 127 && len < (int)sizeof(line) - 1) {
                line[len++] = c;
                vga_putc(c);
            }
        }
        run(line);
    }
}
