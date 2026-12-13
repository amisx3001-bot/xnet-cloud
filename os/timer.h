/* Aura OS — таймер системных тиков (PIT, IRQ0, 100 Гц) */
#ifndef AURA_TIMER_H
#define AURA_TIMER_H

#include <stdint.h>

void     timer_init(void);
uint32_t timer_ticks(void);
uint32_t timer_seconds(void);

#endif
