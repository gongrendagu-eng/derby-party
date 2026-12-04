#!/bin/bash
# usage: batch.sh outfile cfg1 cfg2 ...
out=$1; shift
for c in "$@"; do node run.js "$c" >> $out; done
