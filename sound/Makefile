# SPDX-License-Identifier: GPL-3.0-only
# Copyright (c) 2026 Danijel Markov (Paget96). Paget96 Garage, p96-sound. See NOTICE.
# In the build image (sound/README.md): make, make check.
B ?= build
CFLAGS = -std=gnu11 -O2 -g0 -Wall -Wextra -Wno-missing-field-initializers -Werror -fPIE -fstack-protector-strong -D_FORTIFY_SOURCE=2
# the head unit has no /lib64, its loader is in /lib
LDFLAGS = -pie -Wl,--dynamic-linker=/lib/ld-linux-x86-64.so.2 -Wl,-z,relro,-z,now -Wl,--gc-sections -s
OBJ = $(B)/engine.o $(B)/service.o

$(B)/p96-sound: $(OBJ) Makefile
	$(CC) $(LDFLAGS) -o $@ $(OBJ) -lpthread -ldl -lm
$(B)/%.o: src/%.c src/sound.h | $(B)
	$(CC) $(CFLAGS) -c -o $@ $<
$(B):
	mkdir -p $@
check: $(B)/p96-sound
	sh tools/check_target.sh $<
clean:
	rm -rf $(B)
.PHONY: check clean
