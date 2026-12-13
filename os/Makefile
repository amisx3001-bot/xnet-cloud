# Aura OS — сборка загрузочной дискеты (1.44 МБ)
BUILD   := build
CC      := gcc
AS      := as
LD      := ld
OBJCOPY := objcopy

CFLAGS  := -m32 -ffreestanding -fno-pie -fno-pic -fno-builtin \
           -fno-stack-protector -fno-asynchronous-unwind-tables \
           -fcf-protection=none -mno-sse -mno-sse2 -mno-mmx -msoft-float \
           -O2 -Wall -Wextra -I.
ASFLAGS := --32
LDFLAGS := -m elf_i386 -nostdlib

OBJS := $(BUILD)/entry.o $(BUILD)/isr.o $(BUILD)/kmain.o $(BUILD)/vga.o \
        $(BUILD)/lib.o $(BUILD)/idt.o $(BUILD)/keyboard.o \
        $(BUILD)/timer.o $(BUILD)/shell.o

all: aura.flp

$(BUILD):
	mkdir -p $(BUILD)

# --- загрузчик: ровно 512 байт с сигнатурой 0xAA55 ---
$(BUILD)/boot.bin: boot.s | $(BUILD)
	$(AS) $(ASFLAGS) $< -o $(BUILD)/boot.o
	$(LD) -m elf_i386 -Ttext 0x7C00 -e _start $(BUILD)/boot.o -o $(BUILD)/boot.elf
	$(OBJCOPY) -O binary $(BUILD)/boot.elf $@
	@test $$(stat -c%s $@) -eq 512 || { echo "ошибка: boot.bin != 512 байт"; exit 1; }

# --- ядро ---
$(BUILD)/%.o: %.c | $(BUILD)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD)/%.o: %.s | $(BUILD)
	$(AS) $(ASFLAGS) $< -o $@

$(BUILD)/kernel.elf: $(OBJS) kernel.ld
	$(LD) $(LDFLAGS) -T kernel.ld -o $@ $(OBJS)

$(BUILD)/kernel.bin: $(BUILD)/kernel.elf
	$(OBJCOPY) -O binary $< $@

# --- дискета 1.44 МБ: сектор 0 = загрузчик, с 1-го = ядро ---
aura.flp: $(BUILD)/boot.bin $(BUILD)/kernel.bin
	dd if=/dev/zero of=$@ bs=512 count=2880 status=none
	dd if=$(BUILD)/boot.bin of=$@ conv=notrunc status=none
	dd if=$(BUILD)/kernel.bin of=$@ bs=512 seek=1 conv=notrunc status=none
	@echo "готово: aura.flp ($$(stat -c%s $@) байт), ядро: $$(stat -c%s $(BUILD)/kernel.bin) байт"

clean:
	rm -rf $(BUILD) aura.flp

.PHONY: all clean
