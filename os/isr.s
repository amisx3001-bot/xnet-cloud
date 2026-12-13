/* Aura OS — заготовки обработчиков прерываний (0..47) + общий вход */
.code32
.altmacro

/*
 * Векторы 8,10,11,12,13,14,17: CPU сам кладёт код ошибки — не добавляем ноль.
 * Остальные: кладём фиктивный код ошибки0, чтобы кадр был однородным.
 */
.macro MKISR n
.global isr\n
isr\n:
.if \n == 8 || \n == 10 || \n == 11 || \n == 12 || \n == 13 || \n == 14 || \n == 17
    pushl   $\n
.else
    pushl   $0
    pushl   $\n
.endif
    jmp     isr_common
.endm

.set i, 0
.rept 48
    MKISR %i
    .set i, i + 1
.endr

/* заглушка для неиспользуемых векторов (48..255) */
.global isr_ignore
isr_ignore:
    iret

/* общий пролог: сохранить регистры и вызвать C-обработчик */
.global isr_common
isr_common:
    pusha
    movl    %esp, %eax
    pushl   %eax              /* аргумент: struct regs * */
    call    isr_handler
    addl    $4, %esp
    popa
    addl    $8, %esp          /* убрать int_no + err_code */
    iret

/* таблица адресов заготовок isr0..isr47 — для idt.c */
.global isr_table
isr_table:
.macro MKTBL n
    .long isr\n
.endm
.set j, 0
.rept 48
    MKTBL %j
    .set j, j + 1
.endr

.section .note.GNU-stack,"",@progbits
