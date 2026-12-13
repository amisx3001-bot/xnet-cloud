/* Aura OS — кадр прерывания и обработчики */
#ifndef AURA_ISR_H
#define AURA_ISR_H

#include <stdint.h>

/* Порядок ровно соответствует pusha + int_no + err + eip + cs + eflags в isr.s */
struct regs {
    uint32_t edi, esi, ebp, esp_dummy, ebx, edx, ecx, eax;
    uint32_t int_no, err_code;
    uint32_t eip, cs, eflags;
};

void isr_handler(struct regs *r);

typedef void (*irq_hook_t)(struct regs *r);
void irq_install(int irq, irq_hook_t fn);   /* irq: 0..15 */

#endif
