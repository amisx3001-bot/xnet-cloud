/* Aura OS — клавиатура: IRQ1, кольцевой буфер, раскладка US + Shift */
#include "keyboard.h"
#include "isr.h"
#include "io.h"

#define RING 64

static volatile char ring[RING];
static volatile unsigned rhead, rtail;
static int shift_down, ext_pending;

/* индекс = скан-код (set1), значение = символ без Shift */
static const char map_plain[128] = {
    [0x02] = '1', [0x03] = '2', [0x04] = '3', [0x05] = '4', [0x06] = '5',
    [0x07] = '6', [0x08] = '7', [0x09] = '8', [0x0A] = '9', [0x0B] = '0',
    [0x0C] = '-', [0x0D] = '=',
    [0x0E] = '\b', [0x0F] = '\t',
    [0x10] = 'q', [0x11] = 'w', [0x12] = 'e', [0x13] = 'r', [0x14] = 't',
    [0x15] = 'y', [0x16] = 'u', [0x17] = 'i', [0x18] = 'o', [0x19] = 'p',
    [0x1A] = '[', [0x1B] = ']', [0x1C] = '\n',
    [0x1E] = 'a', [0x1F] = 's', [0x20] = 'd', [0x21] = 'f', [0x22] = 'g',
    [0x23] = 'h', [0x24] = 'j', [0x25] = 'k', [0x26] = 'l',
    [0x27] = ';', [0x28] = '\'', [0x29] = '`',
    [0x2B] = '\\',
    [0x2C] = 'z', [0x2D] = 'x', [0x2E] = 'c', [0x2F] = 'v', [0x30] = 'b',
    [0x31] = 'n', [0x32] = 'm',
    [0x33] = ',', [0x34] = '.', [0x35] = '/',
    [0x37] = '*',
    [0x39] = ' ',
};

static const char map_shift[128] = {
    [0x02] = '!', [0x03] = '@', [0x04] = '#', [0x05] = '$', [0x06] = '%',
    [0x07] = '^', [0x08] = '&', [0x09] = '*', [0x0A] = '(', [0x0B] = ')',
    [0x0C] = '_', [0x0D] = '+',
    [0x0E] = '\b', [0x0F] = '\t',
    [0x10] = 'Q', [0x11] = 'W', [0x12] = 'E', [0x13] = 'R', [0x14] = 'T',
    [0x15] = 'Y', [0x16] = 'U', [0x17] = 'I', [0x18] = 'O', [0x19] = 'P',
    [0x1A] = '{', [0x1B] = '}', [0x1C] = '\n',
    [0x1E] = 'A', [0x1F] = 'S', [0x20] = 'D', [0x21] = 'F', [0x22] = 'G',
    [0x23] = 'H', [0x24] = 'J', [0x25] = 'K', [0x26] = 'L',
    [0x27] = ':', [0x28] = '"', [0x29] = '~',
    [0x2B] = '|',
    [0x2C] = 'Z', [0x2D] = 'X', [0x2E] = 'C', [0x2F] = 'V', [0x30] = 'B',
    [0x31] = 'N', [0x32] = 'M',
    [0x33] = '<', [0x34] = '>', [0x35] = '?',
    [0x37] = '*',
    [0x39] = ' ',
};

static void ring_push(char c)
{
    unsigned next = (rhead + 1) & (RING - 1);
    if (next == rtail) return;      /* буфер полон — молча отбрасываем */
    ring[rhead] = c;
    rhead = next;
}

static char ring_pop(void)
{
    if (rtail == rhead) return 0;
    char c = ring[rtail];
    rtail = (rtail + 1) & (RING - 1);
    return c;
}

static void on_key(struct regs *r)
{
    (void)r;
    uint8_t sc = inb(0x60);

    if (sc == 0xE0) { ext_pending = 1; return; }
    if (ext_pending) { ext_pending = 0; return; }  /* расширенные коды не нужны */

    int make = !(sc & 0x80);
    uint8_t code = sc & 0x7F;

    if (code == 0x2A || code == 0x36) {   /* левый/правый Shift */
        shift_down = make;
        return;
    }
    if (!make) return;                    /* отпускание — игнорируем */

    char c = shift_down ? map_shift[code] : map_plain[code];
    if (c) ring_push(c);
}

void keyboard_init(void)
{
    irq_install(1, on_key);
}

char keyboard_getchar(void)
{
    for (;;) {
        char c = ring_pop();
        if (c) return c;
        cpu_halt();                      /* спим до IRQ (таймер разбудит) */
    }
}
