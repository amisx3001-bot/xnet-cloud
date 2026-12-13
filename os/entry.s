/* Aura OS — 32-битный вход ядра: сегменты, стек, BSS, вызов kmain */
.section .text.entry, "ax"
.global _start
.code32

_start:
    cli
    movw    $0x10, %ax          /* селектор данных из GDT загрузчика */
    movw    %ax, %ds
    movw    %ax, %es
    movw    %ax, %fs
    movw    %ax, %gs
    movw    %ax, %ss
    movl    $0x90000, %esp      /* стек: 64 КБ под верхом conventional-памяти */
    xorl    %ebp, %ebp

    /* обнуление BSS */
    movl    $__bss_start, %edi
    movl    $__bss_end, %ecx
    subl    %edi, %ecx
    cld
    xorb    %al, %al
    rep     stosb

    call    kmain

1:  cli
    hlt
    jmp     1b

.section .note.GNU-stack,"",@progbits
