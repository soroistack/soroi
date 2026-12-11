#!/bin/bash
# gen.sh <lang> <topic> <style> <num> <outfile>
p=$(sed -e "s|LANG|$1|" -e "s|TOPIC|$2|" -e "s|STYLE|$3|" -e "s|NUM|$4|" prompt.txt)
claude -p --model sonnet --tools "" -- "$p" > "$5.tmp" 2>"$5.err" && mv "$5.tmp" "$5"
