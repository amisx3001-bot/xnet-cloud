/* Aura OS — точка входа ядра */
#include "vga.h"
#include "idt.h"
#include "timer.h"
#include "keyboard.h"
#include "shell.h"
#include "banner.h"
#include "io.h"

void kmain(void)
{
    vga_init();

    vga_set_fg(0x0B);                       /* голубой баннер */
    for (int i = 0; BANNER[i]; i++) {
        vga_puts(BANNER[i]);
        vga_putc('\n');
    }

    vga_set_fg(0x07);
    vga_puts("\nAura OS 0.2 (Dawn) | aura-kernel | x86 32-bit ring0\n");
    vga_puts("(c) 2026 PhoneOS project | type 'help'\n");

    idt_init();                             /* IDT + PIC (без sti) */
    timer_init();                           /* PIT100 Гц → IRQ0 */
    keyboard_init();                        /* IRQ1 */
    irq_enable();                           /* всё готово — включаем прерывания */

    shell_run();
}
