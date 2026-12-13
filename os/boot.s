/*
 * Aura OS — загрузчик stage 1 (ровно 512 байт, сектор 0 дискеты).
 * BIOS загружает нас по адресу 0x7C00 в реальном режиме (16 бит).
 * Задача: считать ядро с диска, включить защищённый режим и перейти в него.
 */
    .code16
    .global _start

    .set KERNEL_LBA,        1       /* ядро начинается со второго сектора */
    .set KERNEL_SECTORS,    127     /* до 63.5 КБ (не пересекаем 64К-границу ES:BX) */
    .set KERNEL_SEG,        0x1000  /* ES=0x1000 → линейный адрес ядра 0x10000 */
    .set RETRIES,           4

_start:
    cli
    xorw    %ax, %ax
    movw    %ax, %ds
    movw    %ax, %es
    movw    %ax, %ss
    movw    $0x7C00, %sp
    movb    %dl, boot_drive          /* BIOS отдал нам номер загрузочного диска */
    sti

    movw    $msg_load, %si
    call    puts

    movl    $KERNEL_LBA, %esi        /* LBA следующего сектора */
    movl    $KERNEL_SECTORS, %edi    /* сколько осталось */

load_loop:
    testl   %edi, %edi
    jz      load_done

    movl    $RETRIES, %ebp
retry:
    /* --- LBA (%esi) → CHS: sector=LBA%18+1, head=(LBA/18)%2, cyl=LBA/36 --- */
    movl    %esi, %eax
    xorl    %edx, %edx
    movl    $18, %ecx
    divl    %ecx                    /* eax=LBA/18, edx=LBA%18 */
    inc     %edx                    /* номер сектора в CHS начинается с1 */
    movb    %dl, chs_sec
    movl    %eax, %ebx
    andl    $1, %ebx
    movb    %bl, chs_head
    shrl    $1, %eax
    movb    %al, chs_cyl

    /* --- ES:BX = 0x1000:(LBA-1)*512 --- */
    movl    %esi, %eax
    subl    $1, %eax
    shll    $9, %eax
    movw    %ax, %bx
    movw    $KERNEL_SEG, %ax
    movw    %ax, %es

    movb    $0x02, %ah              /* BIOS: чтение секторов */
    movb    $1, %al                 /* ровно один сектор за раз */
    movb    chs_cyl, %ch
    movb    chs_sec, %cl
    movb    chs_head, %dh
    movb    boot_drive, %dl
    int     $0x13
    jnc     sector_ok

    xorw    %ax, %ax                /* сбой: сброс диска и повтор */
    movb    boot_drive, %dl
    int     $0x13
    decl    %ebp
    jnz     retry
    jmp     disk_error

sector_ok:
    movb    $'.', %al               /* прогресс: точка за каждый сектор */
    movb    $0x0E, %ah
    xorw    %bx, %bx
    int     $0x10
    inc     %esi
    decl    %edi
    jmp     load_loop

load_done:
    movw    $msg_ok, %si
    call    puts

    /* --- быстрый ввод линии A20 --- */
    inb     $0x92, %al
    orb     $2, %al
    outb    %al, $0x92

    /* --- защищённый режим --- */
    cli
    lgdt    gdt_desc
    movl    %cr0, %eax
    orl     $1, %eax
    movl    %eax, %cr0
    ljmp    $0x08, $pm_entry         /* far-jump: перезагрузка CS из GDT */

disk_error:
    movw    $msg_err, %si
    call    puts
1:  hlt
    jmp     1b

/* печать ASCIZ-строки из DS:SI через BIOS (teletype) */
puts:
    lodsb
    testb   %al, %al
    jz      2f
    movb    $0x0E, %ah
    xorw    %bx, %bx
    int     $0x10
    jmp     puts
2:  ret

/* ================= 32-битный вход ================= */
    .code32
pm_entry:
    movw    $0x10, %ax
    movw    %ax, %ds
    movw    %ax, %es
    movw    %ax, %fs
    movw    %ax, %gs
    movw    %ax, %ss
    movl    $0x90000, %esp           /* стек: верх conventional-памяти */
    movl    $0x10000, %eax           /* вход ядра */
    jmp     *%eax

/* ================= GDT (плоская модель) ================= */
    .align 8
gdt:
    .quad   0x0000000000000000       /* 0x00: пустой */
    .quad   0x00CF9A000000FFFF       /* 0x08: код, ring0, base 0, лимит 4Г */
    .quad   0x00CF92000000FFFF       /* 0x10: данные, ring0, base 0, лимит 4Г */
gdt_desc:
    .word   gdt_desc - gdt - 1
    .long   gdt

/* ================= данные загрузчика ================= */
boot_drive: .byte 0
chs_cyl:    .byte 0
chs_head:   .byte 0
chs_sec:    .byte 0
msg_load:   .asciz "Aura OS: loading kernel "
msg_ok:     .asciz " ok\r\n"
msg_err:    .asciz " DISK ERROR\r\n"

    .org    510
    .word   0xAA55

.section .note.GNU-stack,"",@progbits
