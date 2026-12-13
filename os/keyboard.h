/* Aura OS — драйвер клавиатуры PS/2 (скан-коды set1, IRQ1) */
#ifndef AURA_KEYBOARD_H
#define AURA_KEYBOARD_H

void keyboard_init(void);
char keyboard_getchar(void);        /* блокирующее чтение символа */

#endif
