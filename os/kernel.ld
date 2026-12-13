/* Aura OS — линковочный скрипт ядра: плоский бинарь по адресу 0x10000 */
OUTPUT_FORMAT(elf32-i386)
ENTRY(_start)

SECTIONS
{
    . = 0x10000;
    _kernel_start = .;

    .text : {
        *(.text.entry)
        *(.text .text.*)
    }
    .rodata : {
        *(.rodata .rodata.*)
    }
    .data : {
        *(.data .data.*)
    }
    . = ALIGN(4);
    __bss_start = .;
    .bss : {
        *(COMMON)
        *(.bss .bss.*)
    }
    . = ALIGN(4);
    __bss_end = .;

    _kernel_end = .;
}
