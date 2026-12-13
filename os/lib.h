/* Aura OS — минимальная «библиотека» (без libc) */
#ifndef AURA_LIB_H
#define AURA_LIB_H

#include <stdint.h>
#include <stddef.h>

size_t strlen(const char *s);
int    strcmp(const char *a, const char *b);
int    str_eq(const char *a, const char *b);
void  *memcpy(void *dst, const void *src, size_t n);
void  *memset(void *dst, int c, size_t n);
int    memcmp(const void *a, const void *b, size_t n);

/* число → строка; возвращает длину */
uint32_t u32_dec(char *buf, uint32_t v);
/* 0x… (заглавные); возвращает длину */
uint32_t u32_hex(char *buf, uint32_t v);

#endif
