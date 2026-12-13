/* Aura OS — текстовый режим VGA: буфер 0xB8000, аппаратный курсор */
#include "vga.h"
#include "io.h"
#include "lib.h"

#define COLS 80
#define ROWS 25
#define VMEM ((volatile uint16_t *)0xB8000)

static int cur_row, cur_col;
static uint8_t cur_attr = 0x07;      /* серый на чёрном */

static void update_cursor(void)
{
    uint16_t pos = (uint16_t)(cur_row * COLS + cur_col);
    outb(0x3D4, 14);
    outb(0x3D5, (uint8_t)(pos >> 8));
    outb(0x3D4, 15);
    outb(0x3D5, (uint8_t)(pos & 0xFF));
}

static void scroll(void)
{
    for (int r = 1; r < ROWS; r++)
        for (int c = 0; c < COLS; c++)
            VMEM[(r - 1) * COLS + c] = VMEM[r * COLS + c];
    for (int c = 0; c < COLS; c++)
        VMEM[(ROWS - 1) * COLS + c] = (uint16_t)cur_attr << 8 | ' ';
    cur_row = ROWS - 1;
}

void vga_clear(uint8_t attr)
{
    cur_attr = attr;
    for (int i = 0; i < COLS * ROWS; i++)
        VMEM[i] = (uint16_t)attr << 8 | ' ';
    cur_row = cur_col = 0;
    update_cursor();
}

void vga_init(void)
{
    vga_clear(0x07);
}

void vga_set_fg(uint8_t fg)
{
    cur_attr = (uint8_t)((cur_attr & 0xF0) | (fg & 0x0F));
}

void vga_putc(char c)
{
    switch (c) {
    case '\n':
        cur_col = 0;
        cur_row++;
        break;
    case '\r':
        cur_col = 0;
        break;
    case '\b':
        if (cur_col > 0) {
            cur_col--;
            VMEM[cur_row * COLS + cur_col] = (uint16_t)cur_attr << 8 | ' ';
        }
        break;
    case '\t':
        cur_col = (cur_col + 8) & ~7;
        if (cur_col >= COLS) { cur_col = 0; cur_row++; }
        break;
    default:
        VMEM[cur_row * COLS + cur_col] = (uint16_t)cur_attr << 8 | (uint8_t)c;
        cur_col++;
        if (cur_col >= COLS) { cur_col = 0; cur_row++; }
        break;
    }
    if (cur_row >= ROWS) scroll();
    update_cursor();
}

void vga_puts(const char *s)
{
    while (*s) vga_putc(*s++);
}

void vga_putn(uint32_t v)
{
    char buf[12];
    u32_dec(buf, v);
    vga_puts(buf);
}

void vga_putx(uint32_t v)
{
    char buf[12];
    u32_hex(buf, v);
    vga_puts(buf);
}
