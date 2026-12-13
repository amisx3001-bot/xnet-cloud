/* Aura IDT: таблица прерываний, PIC8259, обработка исключений и IRQ */
#include "idt.h"
#include "isr.h"
#include "io.h"
#include "vga.h"

struct idt_entry {
    uint16_t off_lo;
    uint16_t sel;
    uint8_t  zero;
    uint8_t  flags;
    uint16_t off_hi;
} __attribute__((packed));

struct idt_ptr {
    uint16_t limit;
    uint32_t base;
} __attribute__((packed));

static struct idt_entry idt[256];
static irq_hook_t irq_hooks[16];

extern uint32_t isr_table[];        /* заготовки isr0..isr47 (isr.s) */
extern void isr_ignore(void);       /* векторы без обработчиков */

static void idt_set_gate(int n, uint32_t handler, uint16_t sel, uint8_t flags)
{
    idt[n].off_lo = (uint16_t)(handler & 0xFFFF);
    idt[n].sel    = sel;
    idt[n].zero   = 0;
    idt[n].flags  = flags;
    idt[n].off_hi = (uint16_t)((handler >> 16) & 0xFFFF);
}

void irq_install(int irq, irq_hook_t fn)
{
    if (irq >= 0 && irq < 16) irq_hooks[irq] = fn;
}

/* кадр из isr.s: int_no уже в r->int_no */
void isr_handler(struct regs *r)
{
    if (r->int_no < 32) {
        /* исключение — останавливаемся */
        irq_disable();
        vga_set_fg(0x0C);
        vga_puts("\n\nFATAL exception #");
        vga_putn(r->int_no);
        vga_puts(" err=");
        vga_putn(r->err_code);
        vga_puts(" eip=");
        vga_putx(r->eip);
        vga_puts("\nSystem halted.\n");
        for (;;) cpu_halt();
    }

    int irq = (int)r->int_no - 32;
    if (irq >= 0 && irq < 16 && irq_hooks[irq])
        irq_hooks[irq](r);

    /* EOI: ведомому — если вектор из его диапазона, затем ведущему */
    if (r->int_no >= 40) outb(0xA0, 0x20);
    outb(0x20, 0x20);
}

static void pic_remap(void)
{
    outb(0x20, 0x11); io_wait();   /* ICW1: инициализация + ICW4 */
    outb(0xA0, 0x11); io_wait();
    outb(0x21, 0x20); io_wait();   /* ведущий: векторы 32..39 */
    outb(0xA1, 0x28); io_wait();   /* ведомый: векторы 40..47 */
    outb(0x21, 0x04); io_wait();   /* ведомый подключён к IRQ2 */
    outb(0xA1, 0x02); io_wait();
    outb(0x21, 0x01); io_wait();   /* 8086-режим */
    outb(0xA1, 0x01); io_wait();
    outb(0x21, 0xF8);              /* маска: IRQ0 таймер, IRQ1 клавиатура, IRQ2 каскад */
    outb(0xA1, 0xFF);              /* ведомый закрыт */
}

void idt_init(void)
{
    struct idt_ptr ip;

    for (int n = 0; n < 256; n++)
        idt_set_gate(n, (uint32_t)isr_ignore, 0x08, 0x8E);
    for (int n = 0; n < 48; n++)
        idt_set_gate(n, isr_table[n], 0x08, 0x8E);

    ip.limit = (uint16_t)(sizeof(idt) - 1);
    ip.base  = (uint32_t)idt;
    __asm__ volatile("lidt %0" :: "m"(ip));

    pic_remap();
}
