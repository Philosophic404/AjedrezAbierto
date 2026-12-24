all: linux windows
.PHONY: all assets linux windows test clean
assets:
	python3 tools/assets.py
linux: assets
	gcc -std=c11 -O2 -Wall -Wextra -Werror -Ibuild -Wl,-z,noexecstack,-z,relro,-z,now -fPIE -pie -s src/host.c build/assets.s -l:libsqlite3.so.0 -o build/AjedrezAbierto
windows: assets
	python3 tools/winbuild.py
test: linux
	python3 tests/test_host.py
	python3 tests/test_bridge.py
	node tests/test_app.mjs
clean:
	rm -rf build
