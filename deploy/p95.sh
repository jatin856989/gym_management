#!/bin/bash
# Response time summary for the last 24 hours.
cd /opt/gym-app/production && TAG=$(cat ../current) docker compose logs --no-log-prefix --since 24h lb | grep -o '"ms":[0-9]*' | cut -d: -f2 | awk '{print $1/1000}' | sort -n | awk '{a[NR]=$1} END {if(NR) printf "requests %d  p50 %.3fs  p95 %.3fs  p99 %.3fs\n",NR,a[int(NR*.5)+1],a[int(NR*.95)+(NR*.95<NR?1:0)],a[int(NR*.99)+(NR*.99<NR?1:0)]; else print "no requests yet"}'
