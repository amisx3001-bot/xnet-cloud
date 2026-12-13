/* Aura OS — драйвер текстового режима VGA 80×25 */
#ifndef AURA_VGA_H
#define AURA_VGA_H

#include <stdint.h>

void vga_init(void);
void vga_clear(uint8_t attr);
void vga_set_fg(uint8_t fg);        /* атрибут: младший ниббл = цвет */
void vga_putc(char c);
void vga_puts(const char *s);
void vga_putn(uint32_t v);          /* десятичное */
void vga_putx(uint32_t v);          /* 0x…, заглавные */

#endif
