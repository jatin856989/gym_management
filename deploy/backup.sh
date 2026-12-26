#!/bin/sh
# Daily database backup, kept for 14 days. "once" makes one now.
run() { f=/backups/gym-$(date +%Y%m%d-%H%M%S).dump; if pg_dump -h db -U postgres -Fc gym > "$f.part" && pg_restore -l "$f.part" > /dev/null; then mv "$f.part" "$f"; echo "backup ok $f"; else rm -f "$f.part"; echo "BACKUP FAILED"; return 1; fi; }
if [ "$1" = once ]; then run; exit; fi
trap 'exit 0' TERM INT
while :; do [ -n "$(find /backups -name 'gym-*.dump' -mmin -1430)" ] || run; find /backups -name 'gym-*.dump' -mtime +14 -delete; sleep 600 & wait $!; done
