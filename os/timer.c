/* Aura OS — PIT: 100 тиков в секунду, IRQ0 */
#include "timer.h"
#include "isr.h"
#include "io.h"

#define PIT_HZ 100

static volatile uint32_t ticks;

static void on_tick(struct regs *r)
{
    (void)r;
    ticks++;
}

void timer_init(void)
{
    uint32_t divisor = 1193182 / PIT_HZ;   /* вход PIT ~1.193 МГц */
    outb(0x43, 0x36);                      /* канал0, ло/байт, режим3 */
    outb(0x40, (uint8_t)(divisor & 0xFF));
    outb(0x40, (uint8_t)((divisor >> 8) & 0xFF));
    irq_install(0, on_tick);
}

uint32_t timer_ticks(void)   { return ticks; }
uint32_t timer_seconds(void) { return ticks / PIT_HZ; }
