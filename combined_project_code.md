# Complete Project Codebase
Generated on: Tue Dec  8 17:00:14 UTC 2026

## File: Honk_Rules.DAE
````DAE
# ==============================================================================
# OpenWrt Honk-Core / DAE 完整設定檔 (由 CF Sub Converter 動態產生，適配 Honk 最新規範)
# 儲存路徑: /etc/honk/config.dae
# 可在 GitHub 倉庫直接修改此檔案，客戶端拉取時即時生效！
# ==============================================================================

global {
    # 綁定外網介面 (預設 auto 自動偵測。若為 PPPoE 撥接上網，可能需手動改為 pppoe-wan)
    wan_interface: auto
    # 綁定內網介面 (請務必確認你的路由器 LAN 網卡名稱，預設為 br-lan。多網卡可用逗號隔開)
    lan_interface: br-lan

    dial_mode: domain
    allow_insecure: false
    auto_config_kernel_parameter: true
    data_dir: '/etc/honk'
    log_level: info
    log_file: ''

    tcp_check_url: 'https://www.gstatic.com/generate_204'
    tcp_check_http_method: HEAD
    # 個別獨立加上引號，並採用 Google Public DNS 官方正確域名 dns.google:53
    udp_check_dns: 'dns.google:53', '8.8.8.8', '2001:4860:4860::8888'
    check_interval: 300s
    check_tolerance: 50ms

    # 基礎引導 DNS (用於節點與訂閱連結的初始解析)
    bootstrap_resolver: '1.1.1.1:53'

    # 【Honk 最新特性】保存成功獲取的訂閱正文到運行目錄，重啟或斷網時可離線恢復節點
    store_subscribe: true

    # 【Honk 最新特性】持有有歧義 LAN 轉發 UDP 首包，徹底消除遊戲或 UDP 連線首包丟失
    nfqueue_enable: true

    # 【Honk 最新特性】預熱與撥號預算：大訂閱基線關閉額外 UDP/TCP 預熱，保護路由器記憶體
    udp_warm_node_count: 0
    preconnect_node_count: 0
}

# ==============================================================================
# 原生 Web API 與 Doona Web UI (內網瀏覽 http://<路由器IP>:9527)
# ==============================================================================
experimental {
    native_api {
        enabled: true
        # Doona 面板監聽位址 (0.0.0.0 代表允許內網所有設備透過路由器 IP 訪問)
        listen: '0.0.0.0:9527'
        password_auth: true
        config_write: true
        ui: 'embedded'
    }
    cache_file {
        enabled: true
        store_dns: true
    }
}

# ==============================================================================
# 訂閱配置 (直連下載，每 12 小時自動更新)
# ==============================================================================
subscription {
    {{SUB_TAG}}: '{{SUB_URL}}' {
        route: direct
        # 訂閱自動更新間隔 (43200 秒 = 12 小時，可自行更改)
        interval: 43200s
    }
}

# ==============================================================================
# 策略分流群組 (Group)
# 全面採用 Honk 主打的 policy: score 自適應綜合評分策略
# ==============================================================================
group {
    # AI 服務
    AI {
        policy: score
    }

    # 微軟服務
    Microsoft {
        policy: score
    }

    # 遊戲平台
    Game {
        policy: score
    }

    # 蘋果服務
    Apple {
        policy: score
    }

    # 國外主流網站 (非中國)
    Global {
        policy: score
    }

    # 漏網之魚 (預設兜底)
    Fallback {
        policy: score
    }
}

# ==============================================================================
# DNS 智慧解析 (localdns 走本機 dnsmasq，即 OpenWrt 原生 system DNS)
# ==============================================================================
dns {
    # 向上游攜帶 ECS (客戶端近似網段)，改善國內 CDN 解析在地性
    client_subnet: auto

    upstream {
        googledns: 'tcp+udp://8.8.8.8:53'
        googledoh: 'https://8.8.8.8/dns-query'
        cfdns: 'tcp+udp://1.1.1.1:53'
        cfdoh: 'https://1.1.1.1/dns-query'
        localdns: 'udp://127.0.0.1:53'
    }
    routing {
        request {
            # 拒絕 HTTPS 記錄查詢，防止客戶端因 ECH 握手異常中斷
            qtype(https) -> reject
            qname(geosite:category-ads-all) -> reject
            qname(geosite:cn) -> localdns
            fallback: googledoh
        }
        response {
            # 漏網國內網域挽救：若海外 DoH 回傳中國大陸 IP，退回 localdns 重新解析以獲得最優 CDN
            upstream(googledoh) && ip(geoip:cn) -> localdns
            upstream(cfdoh) && ip(geoip:cn) -> localdns
            fallback: accept
        }
    }
}

# ==============================================================================
# eBPF 流量路由規則
# ==============================================================================
routing {
    # 核心系統服務與 DNS 直連，防回環加固
    pname(dnsmasq, systemd-resolved) && l4proto(udp) && dport(53) -> direct(must)
    pname(NetworkManager, systemd-networkd, systemd-resolved, dhcpcd) -> direct
    pname(sing-box, mihomo, frpc, einat) -> direct(must)

    dip(224.0.0.0/3, 'ff00::/8') -> direct

    # 1. 🏠 私有網絡 (旁路由環境採用純 direct，保留 eBPF 狀態追蹤)
    dip(geoip:private) -> direct

    # 2. 🛑 廣告攔截
    domain(geosite:category-ads-all) -> block

    # 3. 💬 AI 服務 (動態注入目標為 AI 組)
    {{AI_RULES}}

    # 4. Ⓜ️ 微軟服務
    domain(geosite:microsoft) -> Microsoft

    # 5. 🎮 遊戲平台
    domain(geosite:steam, geosite:epicgames, geosite:ea, geosite:ubisoft, geosite:blizzard) -> Game

    # 6. 🍎 蘋果服務
    domain(geosite:apple) -> Apple

    # 7. 🌐 非中國 (國外網站)
    domain(geosite:geolocation-!cn) -> Global

    # 8. 🇨🇳 國內服務 (中國國內網域與 IP 全部直連)
    domain(geosite:cn) -> direct
    dip(geoip:cn) -> direct

    # 9. 🐟 漏網之魚 (最終兜底)
    fallback: Fallback
}

````

## File: Sing-Box_Rules.JSON
````JSON
{
  "log": {
    "level": "info",
    "timestamp": true
  },
  "http_clients": [
    {
      "tag": "default"
    }
  ],
  "dns": {
    "servers": [
      {
        "tag": "remote-dns",
        "type": "https",
        "server": "8.8.8.8",
        "detour": "🚀 節點選擇"
      },
      {
        "tag": "remote-cf-dns",
        "type": "https",
        "server": "1.1.1.1",
        "detour": "🚀 節點選擇"
      },
      {
        "tag": "system-dns",
        "type": "local"
      },
      {
        "tag": "local-dns",
        "type": "local"
      },
      {
        "tag": "fakeip-dns",
        "type": "fakeip",
        "inet4_range": "198.18.0.0/15"
      }
    ],
    "rules": [
      {
        "clash_mode": "Direct",
        "server": "system-dns"
      },
      {
        "clash_mode": "Global",
        "query_type": ["A", "AAAA"],
        "server": "fakeip-dns"
      },
      {
        "rule_set": [
          "rs-private"
        ],
        "server": "system-dns"
      },
      {
        "rule_set": [
          "rs-cn"
        ],
        "server": "system-dns",
        "disable_cache": true
      },
      {
        "rule_set": [
          "rs-apple"
        ],
        "server": "system-dns",
        "disable_cache": true
      },
      {
        "query_type": [
          "A",
          "AAAA"
        ],
        "rule_set": [
          "rs-geolocation-!cn",
          "rs-ai"
        ],
        "server": "fakeip-dns"
      }
    ],
    "final": "remote-dns",
    "strategy": "ipv4_only"
  },
  "inbounds": [
    {
      "type": "tun",
      "tag": "tun-in",
      "interface_name": "tun0",
      "address": [
        "172.19.0.1/30"
      ],
      "stack": "mixed",
      "auto_route": true,
      "strict_route": true
    }
  ],
  "outbounds": [
    { "type": "selector", "tag": "🚀 節點選擇", "outbounds": ["⚡ 自動選擇", "DIRECT"] },
    { "type": "urltest", "tag": "⚡ 自動選擇", "outbounds": [], "url": "https://www.gstatic.com/generate_204", "interval": "3m", "tolerance": 50 },
    { "type": "selector", "tag": "💬 AI 服務", "outbounds": ["⚡ 自動選擇", "🚀 節點選擇"] },
    { "type": "selector", "tag": "🍎 蘋果服務", "outbounds": ["DIRECT", "🚀 節點選擇"] },
    { "type": "selector", "tag": "Ⓜ️ 微軟服務", "outbounds": ["DIRECT", "🚀 節點選擇"] },
    { "type": "selector", "tag": "🎮 遊戲平台", "outbounds": ["DIRECT", "🚀 節點選擇"] },
    { "type": "selector", "tag": "🌐 非中國", "outbounds": ["🚀 節點選擇", "DIRECT"] },
    { "type": "selector", "tag": "🇨🇳 國內服務", "outbounds": ["DIRECT", "🚀 節點選擇"] },
    { "type": "selector", "tag": "🏠 私有網絡", "outbounds": ["DIRECT"] },
    { "type": "selector", "tag": "🐟 漏網之魚", "outbounds": ["🚀 節點選擇", "DIRECT"] },
    { "type": "selector", "tag": "🛑 廣告攔截", "outbounds": ["REJECT", "DIRECT"] },
    
    { "type": "direct", "tag": "DIRECT" },
    { "type": "block", "tag": "REJECT" }
  ],
  "route": {
    "default_domain_resolver": "system-dns",
    "default_http_client": "default",
    "rule_set": [
      { "type": "remote", "tag": "rs-ai", "format": "binary", "url": "https://raw.githubusercontent.com/sammy0101/myself/refs/heads/main/geosite_ai_hk_proxy.srs" },
      { "type": "remote", "tag": "rs-apple", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/apple.srs" },
      { "type": "remote", "tag": "rs-microsoft", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/microsoft.srs" },
      { "type": "remote", "tag": "rs-steam", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/steam.srs" },
      { "type": "remote", "tag": "rs-epicgames", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/epicgames.srs" },
      { "type": "remote", "tag": "rs-ea", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/ea.srs" },
      { "type": "remote", "tag": "rs-ubisoft", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/ubisoft.srs" },
      { "type": "remote", "tag": "rs-blizzard", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/blizzard.srs" },
      { "type": "remote", "tag": "rs-geolocation-!cn", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/geolocation-!cn.srs" },
      { "type": "remote", "tag": "rs-cn", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/cn.srs" },
      { "type": "remote", "tag": "ip-cn", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geoip/cn.srs" },
      { "type": "remote", "tag": "rs-ads", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/category-ads-all.srs" },
      { "type": "remote", "tag": "rs-private", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geosite/private.srs" },
      { "type": "remote", "tag": "ip-private", "format": "binary", "url": "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/sing/geo/geoip/private.srs" }
    ],
    "rules": [
      {
        "action": "sniff"
      },
      { "protocol": "dns", "action": "hijack-dns" },
      { "clash_mode": "Direct", "outbound": "DIRECT" },
      { "clash_mode": "Global", "outbound": "🚀 節點選擇" },
      { "rule_set": "rs-ads", "outbound": "🛑 廣告攔截" },
      { "rule_set": ["rs-private", "ip-private"], "outbound": "🏠 私有網絡" },
      { "rule_set": "rs-ai", "outbound": "💬 AI 服務" },
      { "rule_set": "rs-microsoft", "outbound": "Ⓜ️ 微軟服務" },
      { "rule_set": ["rs-steam", "rs-epicgames", "rs-ea", "rs-ubisoft", "rs-blizzard"], "outbound": "🎮 遊戲平台" },
      { "rule_set": "rs-geolocation-!cn", "outbound": "🌐 非中國" },
      { "rule_set": "rs-apple", "outbound": "🍎 蘋果服務" },
      { "rule_set": ["rs-cn", "ip-cn"], "outbound": "🇨🇳 國內服務" },
      { "outbound": "🐟 漏網之魚" }
    ],
    "auto_detect_interface": true
  },
  "experimental": {
    "cache_file": {
      "enabled": true,
      "store_fakeip": true
    },
    "clash_api": {
      "external_controller": "127.0.0.1:9090",
      "external_ui": "ui",
      "secret": "",
      "default_mode": "rule"
    }
  }
}

````

## File: argo.sh
````sh
#!/bin/bash
# Cloudflare Argo Tunnel 一鍵部署腳本 (增強版 2.1)
# 專案網址: https://github.com/sammy0101/cf-sub-converter

GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m'

NODE_TYPE="{{NODE_TYPE}}"
VLESS_UUID="{{VLESS_UUID}}"
VLESS_PATH="{{VLESS_PATH}}"
VLESS_TYPE="{{VLESS_TYPE}}"
VLESS_PORT="{{VLESS_PORT}}"
NODE_NAME="{{NODE_NAME}}"
TUNNEL_TOKEN="{{TUNNEL_TOKEN}}"
CUSTOM_DOMAIN="{{CUSTOM_DOMAIN}}"
VLESS_TLS="{{VLESS_TLS}}"
ORIGIN_HOST="{{ORIGIN_HOST}}"

echo -e "${GREEN}=== 開始部署 Cloudflare Argo 隧道 (${NODE_NAME}) ===${NC}"

if [ "$EUID" -ne 0 ]; then
  echo -e "${RED}錯誤: 請使用 root 權限執行此腳本！${NC}"
  exit 1
fi

# 1. 偵測 CPU 架構並安裝 cloudflared
if ! command -v cloudflared &> /dev/null; then
    ARCH=$(uname -m)
    case "$ARCH" in
        x86_64|amd64) CF_ARCH="amd64" ;;
        aarch64|arm64) CF_ARCH="arm64" ;;
        armv7l|armhf) CF_ARCH="arm" ;;
        i386|i686) CF_ARCH="386" ;;
        *) CF_ARCH="amd64" ;;
    esac
    echo "正在下載安裝 cloudflared (linux-${CF_ARCH})..."
    curl -L "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${CF_ARCH}" -o /usr/local/bin/cloudflared
    chmod +x /usr/local/bin/cloudflared
else
    echo "cloudflared 已存在，跳過安裝。"
fi

NAME_HASH=$(printf '%s' "$NODE_NAME" | md5sum 2>/dev/null | cut -c1-6 || echo "0")
SAFE_NODE_NAME="$(printf '%s' "$NODE_NAME" | sed 's/[^a-zA-Z0-9]/_/g')_${NAME_HASH}"

# 2. 自動探測與修正連接埠
DETECTED_PORT="$VLESS_PORT"
if command -v ss &> /dev/null; then
    if ! ss -tln | grep -qE ":$VLESS_PORT([[:space:]]|$)"; then
        echo -e "${RED}警告: 本地轉發埠 $VLESS_PORT 未監聽，正在探測...${NC}"
        if ss -tln | grep -qE ":443([[:space:]]|$)"; then
            echo -e "${GREEN}自動修正：轉發目標為 443 埠。${NC}"
            DETECTED_PORT="443"
        elif ss -tln | grep -qE ":80([[:space:]]|$)"; then
            echo -e "${GREEN}自動修正：轉發目標為 80 埠。${NC}"
            DETECTED_PORT="80"
        fi
    fi
fi

# 3. 智慧探測 TLS（優先參考節點原始設定，再輔以本機探測）
DETECTED_TLS="false"
if [ "$VLESS_TLS" = "true" ] || curl -s -k --connect-timeout 2 "https://127.0.0.1:$DETECTED_PORT" &>/dev/null; then
    echo "偵測到本地為 HTTPS/TLS 加密埠，開啟 TLS 轉發與 SNI 對齊。"
    DETECTED_TLS="true"
fi

LOCAL_URL="http://127.0.0.1:$DETECTED_PORT"
EXTRA_ARGS=""
if [ "$DETECTED_TLS" = "true" ]; then
    LOCAL_URL="https://127.0.0.1:$DETECTED_PORT"
    EXTRA_ARGS="--no-tls-verify"
fi

if [ -n "$ORIGIN_HOST" ]; then
    EXTRA_ARGS="$EXTRA_ARGS --http-host-header $ORIGIN_HOST"
    if [ "$DETECTED_TLS" = "true" ]; then
        EXTRA_ARGS="$EXTRA_ARGS --origin-server-name $ORIGIN_HOST"
    fi
fi

# 4. 啟動隧道
if [ -n "$TUNNEL_TOKEN" ]; then
    echo -e "${GREEN}【固定隧道模式】正在啟動服務...${NC}"
    cloudflared service uninstall &> /dev/null
    cloudflared service install "$TUNNEL_TOKEN"
    systemctl daemon-reload
    systemctl enable cloudflared
    systemctl restart cloudflared
    echo -e "${GREEN}固定域名隧道部署完成！${NC}"
else
    echo -e "${GREEN}【臨時隧道模式】正在啟動 Quick Tunnel...${NC}"
    systemctl stop "cloudflared-argo-${SAFE_NODE_NAME}" &> /dev/null

    cat <<EOF > "/etc/systemd/system/cloudflared-argo-${SAFE_NODE_NAME}.service"
[Unit]
Description=Cloudflare Argo Tunnel for ${NODE_NAME}
After=network.target

[Service]
Type=simple
User=root
ExecStart=/usr/local/bin/cloudflared tunnel --url $LOCAL_URL $EXTRA_ARGS
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

    systemctl daemon-reload
    systemctl enable "cloudflared-argo-${SAFE_NODE_NAME}"
    systemctl start "cloudflared-argo-${SAFE_NODE_NAME}"

    echo "正在等待 Cloudflare 分配臨時域名..."
    TEMP_DOMAIN=""
    for i in {1..15}; do
        sleep 1
        TEMP_DOMAIN=$(journalctl -u "cloudflared-argo-${SAFE_NODE_NAME}" -n 50 --no-pager 2>/dev/null | grep -o 'https://[a-zA-Z0-9-]*\.trycloudflare\.com' | tail -n 1 | cut -d'/' -f3)
        if [ -n "$TEMP_DOMAIN" ]; then
            break
        fi
    done

    if [ -n "$TEMP_DOMAIN" ]; then
        echo -e "${GREEN}獲取臨時域名成功: $TEMP_DOMAIN${NC}"
    else
        echo -e "${RED}超時未獲取到域名，請手動檢查 journalctl -u cloudflared-argo-${SAFE_NODE_NAME}${NC}"
    fi
fi

````

## File: package.json
````json
{
  "name": "cf-sub-converter",
  "version": "4.1.2",
  "private": true,
  "scripts": {
    "deploy": "wrangler deploy",
    "dev": "wrangler dev",
    "start": "wrangler dev",
    "argo": "tsx scripts/argo-converter.ts"
  },
  "dependencies": {
    "js-yaml": "^4.1.0"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "^4.20240208.0",
    "@types/js-yaml": "^4.0.9",
    "tsx": "^4.7.1",
    "typescript": "^5.3.3",
    "wrangler": "^3.28.1"
  }
}

````

## File: Clash_Rules.YAML
````YAML
port: 7890
socks-port: 7891
mixed-port: 7893
redir-port: 7892
tproxy-port: 7895
allow-lan: true
bind-address: "*"
mode: rule
log-level: info
ipv6: false
external-controller: 0.0.0.0:9090
tcp-concurrent: true
unified-delay: true

fast-open: false

profile:
  store-selected: true
  store-fake-ip: true

sniffer:
  enable: true
  override-destination: true
  sniff:
    QUIC:
      ports: [443]
    TLS:
      ports: [443, 8443]
    HTTP:
      ports: [80, 8080, 8880]
      override-destination: true
  force-domain:
    - "+.netflix.com"
    - "+.nflxvideo.net"
    - "+.amazonaws.com"
    - "+.media.dssott.com"
  skip-domain:
    - "+.apple.com"
    - "Mijia Cloud"
    - "dlg.io.mi.com"
    - "+.oray.com"
    - "+.sunlogin.net"
    - "+.push.apple.com"
  parse-pure-ip: true
  force-dns-mapping: true

dns:
  enable: true
  ipv6: false
  listen: 0.0.0.0:1053
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  fake-ip-filter-mode: blacklist
  respect-rules: true
  fake-ip-filter:
    # 1. 本地局域網與保留頂級域
    - '*.lan'
    - '*.localdomain'
    - '*.example'
    - '*.invalid'
    - '*.localhost'
    - '*.test'
    - '*.local'
    - '*.home.arpa'
    # 2. 網絡連通性測試 (NCSI / 門戶認證)
    - '*.msftconnecttest.com'
    - '*.msftncsi.com'
    - 'msftconnecttest.com'
    - 'msftncsi.com'
    - 'captive.apple.com'
    - 'connectivitycheck.gstatic.com'
    - 'connectivitycheck.platform.hicloud.com'
    - 'detectportal.firefox.com'
    - '+.market.xiaomi.com'
    # 3. NTP 時間同步服務
    - 'time.*.com'
    - 'time.*.gov'
    - 'time.*.edu.cn'
    - 'time.*.apple.com'
    - 'time.apple.com'
    - 'time-ios.apple.com'
    - 'ntp.*.com'
    - '+.pool.ntp.org'
    # 4. 主機遊戲聯機與 STUN NAT 穿透
    - 'stun.*.*'
    - 'stun.*.*.*'
    - '+.stun.*.*'
    - '+.stun.*.*.*'
    - '*.srv.nintendo.net'
    - '*.stun.playstation.net'
    - '+.playstation.net'
    - '+.playstation.com'
    - '+.sonyentertainmentnetwork.com'
    - 'xbox.*.microsoft.com'
    - '*.xboxlive.com'
    - '*.battlenet.com.cn'
    - '*.wotblitz.cn'
    - '*.wggames.cn'
    - '*.wowsblitz.cn'
    # 5. Aethersailor 專屬推薦：Google Play 商店更新防轉圈
    - '+.services.googleapis.cn'
    - '+.googleapis.cn'
    - '+.xn--ngstr-lra8j.com'
    - 'clientservices.googleapis.com'
    # 6. 規則集直連 (國內域名與私有網段返回真實 IP)
    - 'rule-set:cn'
    - 'rule-set:private'
    - 'rule-set:apple'

  default-nameserver:
    - system
    - 119.29.29.29
    - 223.5.5.5
    - 1.1.1.1
    - 8.8.8.8

  direct-nameserver:
    - system

  proxy-server-nameserver:
    - https://223.5.5.5/dns-query
    - https://doh.pub/dns-query
    - https://1.1.1.1/dns-query

  nameserver-policy:
    "rule-set:private":
      - system
    "rule-set:cn":
      - system
      - https://223.5.5.5/dns-query
      - https://doh.pub/dns-query
    "rule-set:apple":
      - system

  nameserver:
    - https://8.8.8.8/dns-query
    - https://1.1.1.1/dns-query

proxies:

proxy-groups:
  - name: 🚀 節點選擇
    type: select
    proxies:
      - ⚡ 自動選擇
      - DIRECT

  - name: ⚡ 自動選擇
    type: url-test
    url: http://www.gstatic.com/generate_204
    interval: 300
    tolerance: 50
    proxies:

  - name: 💬 AI 服務
    type: select
    proxies:
      - ⚡ 自動選擇
      - 🚀 節點選擇

  - name: 🍎 蘋果服務
    type: select
    proxies:
      - DIRECT
      - 🚀 節點選擇

  - name: Ⓜ️ 微軟服務
    type: select
    proxies:
      - DIRECT
      - 🚀 節點選擇

  - name: 🎮 遊戲平台
    type: select
    proxies:
      - DIRECT
      - 🚀 節點選擇

  - name: 🌐 非中國
    type: select
    proxies:
      - 🚀 節點選擇
      - DIRECT

  - name: 🇨🇳 國內服務
    type: select
    proxies:
      - DIRECT
      - 🚀 節點選擇

  - name: 🏠 私有網絡
    type: select
    proxies:
      - DIRECT

  - name: 🐟 漏網之魚
    type: select
    proxies:
      - 🚀 節點選擇
      - DIRECT

  - name: 🛑 廣告攔截
    type: select
    proxies:
      - REJECT
      - DIRECT

rule-providers:
  my-ai:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/sammy0101/myself/refs/heads/main/geosite_ai_hk_proxy.mrs"
    path: ./ruleset/my-ai.mrs
    interval: 86400

  category-ads-all:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/category-ads-all.mrs"
    path: ./ruleset/category-ads-all.mrs
    interval: 86400

  private:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/private.mrs"
    path: ./ruleset/private.mrs
    interval: 86400

  private-ip:
    type: http
    behavior: ipcidr
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geoip/private.mrs"
    path: ./ruleset/private-ip.mrs
    interval: 86400

  microsoft:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/microsoft.mrs"
    path: ./ruleset/microsoft.mrs
    interval: 86400

  steam:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/steam.mrs"
    path: ./ruleset/steam.mrs
    interval: 86400

  epicgames:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/epicgames.mrs"
    path: ./ruleset/epicgames.mrs
    interval: 86400

  ea:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/ea.mrs"
    path: ./ruleset/ea.mrs
    interval: 86400

  ubisoft:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/ubisoft.mrs"
    path: ./ruleset/ubisoft.mrs
    interval: 86400

  blizzard:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/blizzard.mrs"
    path: ./ruleset/blizzard.mrs
    interval: 86400

  apple:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/apple.mrs"
    path: ./ruleset/apple.mrs
    interval: 86400

  geolocation-non-cn:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/geolocation-!cn.mrs"
    path: ./ruleset/geolocation-non-cn.mrs
    interval: 86400

  cn:
    type: http
    behavior: domain
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/cn.mrs"
    path: ./ruleset/cn.mrs
    interval: 86400

  cn-ip:
    type: http
    behavior: ipcidr
    format: mrs
    url: "https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geoip/cn.mrs"
    path: ./ruleset/cn-ip.mrs
    interval: 86400

rules:
  - RULE-SET,category-ads-all,🛑 廣告攔截
  - RULE-SET,private,🏠 私有網絡
  - RULE-SET,private-ip,🏠 私有網絡,no-resolve
  - RULE-SET,my-ai,💬 AI 服務
  - RULE-SET,microsoft,Ⓜ️ 微軟服務
  - RULE-SET,steam,🎮 遊戲平台
  - RULE-SET,epicgames,🎮 遊戲平台
  - RULE-SET,ea,🎮 遊戲平台
  - RULE-SET,ubisoft,🎮 遊戲平台
  - RULE-SET,blizzard,🎮 遊戲平台
  - RULE-SET,apple,🍎 蘋果服務
  - RULE-SET,geolocation-non-cn,🌐 非中國
  - RULE-SET,cn,🇨🇳 國內服務
  - RULE-SET,cn-ip,🇨🇳 國內服務,no-resolve
  - MATCH,🐟 漏網之魚

````

## File: src/config/rules.ts
````ts
// src/config/rules.ts
export const REMOTE_CONFIG = {
  singbox: 'https://raw.githubusercontent.com/sammy0101/cf-sub-converter/refs/heads/main/Sing-Box_Rules.JSON',
  clash: 'https://raw.githubusercontent.com/sammy0101/cf-sub-converter/refs/heads/main/Clash_Rules.YAML',
  honk: 'https://raw.githubusercontent.com/sammy0101/cf-sub-converter/refs/heads/main/Honk_Rules.DAE'
};

// 內嵌緊急降級模板 (Sing-Box 純 IPv4 獨立可用版，不依賴外部遠端 rule_set)
export const FALLBACK_SINGBOX_RULES = JSON.stringify({
  log: { level: 'info' },
  http_clients: [{ tag: 'default' }],
  dns: {
    servers: [
      { tag: 'remote-dns', type: 'https', server: '8.8.8.8', detour: '🚀 節點選擇' },
      { tag: 'remote-cf-dns', type: 'https', server: '1.1.1.1', detour: '🚀 節點選擇' },
      { tag: 'system-dns', type: 'local' },
      { tag: 'fakeip-dns', type: 'fakeip', inet4_range: '198.18.0.0/15' }
    ],
    rules: [
      { clash_mode: 'Direct', server: 'system-dns' },
      { clash_mode: 'Global', query_type: ['A', 'AAAA'], server: 'fakeip-dns' },
      { query_type: ['A', 'AAAA'], server: 'fakeip-dns' }
    ],
    final: 'remote-dns',
    strategy: 'ipv4_only'
  },
  inbounds: [
    {
      type: 'tun',
      tag: 'tun-in',
      interface_name: 'tun0',
      auto_route: true,
      strict_route: true,
      address: ['172.19.0.1/30'],
      stack: 'mixed'
    }
  ],
  outbounds: [
    { type: 'selector', tag: '🚀 節點選擇', outbounds: ['⚡ 自動選擇', 'DIRECT'] },
    { type: 'urltest', tag: '⚡ 自動選擇', outbounds: [], url: 'https://www.gstatic.com/generate_204', interval: '3m' },
    { type: 'direct', tag: 'DIRECT' },
    { type: 'block', tag: 'REJECT' }
  ],
  route: {
    default_domain_resolver: 'system-dns',
    default_http_client: 'default',
    rules: [
      { action: 'sniff' },
      { protocol: 'dns', action: 'hijack-dns' },
      { clash_mode: 'Direct', outbound: 'DIRECT' },
      { clash_mode: 'Global', outbound: '🚀 節點選擇' },
      { ip_is_private: true, outbound: 'DIRECT' },
      { outbound: '🚀 節點選擇' }
    ],
    auto_detect_interface: true
  },
  experimental: {
    cache_file: { enabled: true, store_fakeip: true }
  }
});

// 內嵌緊急降級模板 (Clash Meta 獨立可用版，不依賴未定義的 rule-providers)
export const FALLBACK_CLASH_RULES = `
port: 7890
allow-lan: true
mode: rule
log-level: info
proxies: []
proxy-groups:
  - name: 🚀 節點選擇
    type: select
    proxies:
      - ⚡ 自動選擇
      - DIRECT
  - name: ⚡ 自動選擇
    type: url-test
    url: http://www.gstatic.com/generate_204
    interval: 300
    proxies: []
dns:
  enable: true
  enhanced-mode: fake-ip
  fake-ip-filter:
    - '*.lan'
    - '*.localdomain'
    - '*.example'
    - '*.invalid'
    - '*.localhost'
    - '*.test'
    - '*.local'
    - '*.home.arpa'
    - '*.msftconnecttest.com'
    - '*.msftncsi.com'
    - 'msftconnecttest.com'
    - 'msftncsi.com'
    - 'captive.apple.com'
    - 'connectivitycheck.gstatic.com'
    - 'connectivitycheck.platform.hicloud.com'
    - 'detectportal.firefox.com'
    - '+.market.xiaomi.com'
    - 'time.*.com'
    - 'time.*.gov'
    - 'time.*.edu.cn'
    - 'time.*.apple.com'
    - 'time.apple.com'
    - 'time-ios.apple.com'
    - 'ntp.*.com'
    - '+.pool.ntp.org'
    - 'stun.*.*'
    - 'stun.*.*.*'
    - '+.stun.*.*'
    - '+.stun.*.*.*'
    - '*.srv.nintendo.net'
    - '*.stun.playstation.net'
    - '+.playstation.net'
    - '+.playstation.com'
    - '+.sonyentertainmentnetwork.com'
    - 'xbox.*.microsoft.com'
    - '*.xboxlive.com'
    - '*.battlenet.com.cn'
    - '*.wotblitz.cn'
    - '*.wggames.cn'
    - '*.wowsblitz.cn'
    - '+.services.googleapis.cn'
    - '+.googleapis.cn'
    - '+.xn--ngstr-lra8j.com'
    - 'clientservices.googleapis.com'
  default-nameserver:
    - system
    - 119.29.29.29
    - 223.5.5.5
    - 1.1.1.1
    - 8.8.8.8
  direct-nameserver:
    - system
  nameserver-policy:
    "+.cn":
      - system
      - https://223.5.5.5/dns-query
      - https://doh.pub/dns-query
  nameserver:
    - https://8.8.8.8/dns-query
    - https://1.1.1.1/dns-query
rules:
  - IP-CIDR,127.0.0.0/8,DIRECT,no-resolve
  - IP-CIDR,10.0.0.0/8,DIRECT,no-resolve
  - IP-CIDR,172.16.0.0/12,DIRECT,no-resolve
  - IP-CIDR,192.168.0.0/16,DIRECT,no-resolve
  - GEOIP,CN,DIRECT
  - MATCH,🚀 節點選擇
`;

export const FALLBACK_HONK_RULES = `# ==============================================================================
# OpenWrt Honk-Core / DAE 完整設定檔 (降級應急模板)
# 儲存路徑: /etc/honk/config.dae
# ==============================================================================

global {
    wan_interface: auto
    lan_interface: br-lan
    dial_mode: domain
    allow_insecure: false
    auto_config_kernel_parameter: true
    data_dir: '/etc/honk'
    log_level: info
    log_file: ''
    tcp_check_url: 'https://www.gstatic.com/generate_204'
    tcp_check_http_method: HEAD
    udp_check_dns: 'dns.google:53', '8.8.8.8', '2001:4860:4860::8888'
    check_interval: 300s
    check_tolerance: 50ms
    bootstrap_resolver: '1.1.1.1:53'
    store_subscribe: true
    nfqueue_enable: true
    udp_warm_node_count: 0
    preconnect_node_count: 0
}

experimental {
    native_api {
        enabled: true
        listen: '0.0.0.0:9527'
        password_auth: true
        config_write: true
        ui: 'embedded'
    }
    cache_file {
        enabled: true
        store_dns: true
    }
}

subscription {
    {{SUB_TAG}}: '{{SUB_URL}}' {
        route: direct
        interval: 43200s
    }
}

group {
    AI {
        policy: score
    }
    Microsoft {
        policy: score
    }
    Game {
        policy: score
    }
    Apple {
        policy: score
    }
    Global {
        policy: score
    }
    Fallback {
        policy: score
    }
}

dns {
    client_subnet: auto
    upstream {
        googledns: 'tcp+udp://8.8.8.8:53'
        googledoh: 'https://8.8.8.8/dns-query'
        cfdns: 'tcp+udp://1.1.1.1:53'
        cfdoh: 'https://1.1.1.1/dns-query'
        localdns: 'udp://127.0.0.1:53'
    }
    routing {
        request {
            qtype(https) -> reject
            qname(geosite:category-ads-all) -> reject
            qname(geosite:cn) -> localdns
            fallback: googledoh
        }
        response {
            upstream(googledoh) && ip(geoip:cn) -> localdns
            upstream(cfdoh) && ip(geoip:cn) -> localdns
            fallback: accept
        }
    }
}

routing {
    pname(dnsmasq, systemd-resolved) && l4proto(udp) && dport(53) -> direct(must)
    pname(NetworkManager, systemd-networkd, systemd-resolved, dhcpcd) -> direct
    pname(sing-box, mihomo, frpc, einat) -> direct(must)
    dip(224.0.0.0/3, 'ff00::/8') -> direct
    dip(geoip:private) -> direct
    domain(geosite:category-ads-all) -> block

    {{AI_RULES}}

    domain(geosite:microsoft) -> Microsoft
    domain(geosite:steam, geosite:epicgames, geosite:ea, geosite:ubisoft, geosite:blizzard) -> Game
    domain(geosite:apple) -> Apple
    domain(geosite:geolocation-!cn) -> Global
    domain(geosite:cn) -> direct
    dip(geoip:cn) -> direct
    fallback: Fallback
}
`;

````

## File: src/index.ts
````ts
// src/index.ts
// @ts-ignore
import packageJson from '../package.json';
import { Env } from './types';
import { handleArgoRoutes } from './routes/argo';
import { handleAdminRoutes } from './routes/admin';
import { handleFavsRoutes } from './routes/favs';
import { handleSubRoute } from './routes/sub';

const version = packageJson.version;

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Password, X-Login-Attempt'
        }
      });
    }

    if (request.method === 'GET' && url.pathname === '/version') {
      return new Response(`subconverter v${version} ${url.host} backend\n`, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }

    const argoResp = await handleArgoRoutes(request, env, url);
    if (argoResp) return argoResp;

    const adminResp = await handleAdminRoutes(request, env, ctx, url);
    if (adminResp) return adminResp;

    const favsResp = await handleFavsRoutes(request, env, ctx, url);
    if (favsResp) return favsResp;

    return handleSubRoute(request, env, ctx, url, version);
  }
};

````

## File: src/generators/honk.ts
````ts
// src/generators/honk.ts
import { ProxyNode } from '../types';
import { REMOTE_CONFIG, FALLBACK_HONK_RULES } from '../config/rules';
import { fetchTemplateDirect } from './common';

const AI_DAE_URL = 'https://raw.githubusercontent.com/sammy0101/myself/refs/heads/main/geosite_ai_hk_proxy.dae';
const FALLBACK_AI_DAE_RULE = 'domain(geosite:openai, geosite:anthropic) -> AI';

export async function toHonk(
  _nodes: ProxyNode[],
  subUrl?: string,
  profileName?: string,
  forceRefresh = false
): Promise<string> {
  const [template, aiRawText] = await Promise.all([
    fetchTemplateDirect(REMOTE_CONFIG.honk, FALLBACK_HONK_RULES, forceRefresh),
    fetchTemplateDirect(AI_DAE_URL, '', forceRefresh)
  ]);

  let aiRulesBody = FALLBACK_AI_DAE_RULE;
  if (aiRawText && aiRawText.includes('domain(')) {
    aiRulesBody = aiRawText.replace(/->\s*proxy/g, '-> AI').trim();
  }

  const finalSubTag = (profileName || 'My_Sub').replace(/[^a-zA-Z0-9_-]/g, '_');
  const targetSubUrl = (subUrl || 'https://example.com/sub?target=base64').replace(/'/g, '%27');

  return template
    .replace(/{{SUB_TAG}}/g, finalSubTag)
    .replace(/{{SUB_URL}}/g, targetSubUrl)
    .replace(/{{AI_RULES}}/g, aiRulesBody);
}

````

## File: src/generators/legacy.ts
````ts
// src/generators/legacy.ts
import { ProxyNode } from '../types';

export function toSurge(nodes: ProxyNode[]): string {
  const lines: string[] = ['[Proxy]'];
  const nodeNames: string[] = [];
  const wgSections: string[] = [];

  for (const node of nodes) {
    let line = '';
    const name = node.name.replace(/[,=]/g, '').trim();

    if (node.type === 'shadowsocks') {
      line = `${name} = ss, ${node.server}, ${node.port}, encrypt-method=${node.cipher}, password=${node.password}, udp-relay=true`;
      if (node.sni) line += `, sni=${node.sni}`;
    } else if (node.type === 'trojan') {
      line = `${name} = trojan, ${node.server}, ${node.port}, password=${node.password}, sni=${node.sni || node.server}, skip-cert-verify=${node.skipCertVerify ? 'true' : 'false'}, udp-relay=true`;
      if (node.network === 'ws') {
        line += `, ws=true, ws-path=${node.wsPath || '/'}`;
        if (node.wsHeaders?.Host) line += `, ws-headers=Host:${node.wsHeaders.Host}`;
      }
    } else if (node.type === 'vmess') {
      line = `${name} = vmess, ${node.server}, ${node.port}, username=${node.uuid}, tls=${node.tls ? 'true' : 'false'}, udp-relay=true`;
      if (node.sni) line += `, sni=${node.sni}`;
      if (node.network === 'ws') {
        line += `, ws=true, ws-path=${node.wsPath || '/'}`;
        if (node.wsHeaders?.Host) line += `, ws-headers=Host:${node.wsHeaders.Host}`;
      }
    } else if (node.type === 'vless') {
      line = `${name} = vless, ${node.server}, ${node.port}, username=${node.uuid}, tls=${node.tls ? 'true' : 'false'}, sni=${node.sni || node.server}, skip-cert-verify=${node.skipCertVerify ? 'true' : 'false'}, udp-relay=true`;
      if (node.network === 'ws') {
        line += `, ws=true, ws-path=${node.wsPath || '/'}`;
        if (node.wsHeaders?.Host) line += `, ws-headers=Host:${node.wsHeaders.Host}`;
      }
    } else if (node.type === 'hysteria2') {
      line = `${name} = hysteria2, ${node.server}, ${node.port}, password=${node.password}, sni=${node.sni || node.server}, skip-cert-verify=${node.skipCertVerify ? 'true' : 'false'}, udp-relay=true`;
    } else if (node.type === 'tuic') {
      line = `${name} = tuic, ${node.server}, ${node.port}, token=${node.password}, sni=${node.sni || node.server}, skip-cert-verify=${node.skipCertVerify ? 'true' : 'false'}`;
    } else if (node.type === 'wireguard' && node.wireguard) {
      const wg = node.wireguard;
      const safeSecName = name.replace(/[^a-zA-Z0-9_-]/g, '_');
      line = `${name} = wireguard, section-name=${safeSecName}`;

      let wgSec = `\n[WireGuard ${safeSecName}]\n`;
      wgSec += `private-key = ${wg.privateKey}\n`;
      wgSec += `self-ip = ${wg.localAddress[0]?.split('/')[0] || '10.2.0.2'}\n`;
      if (wg.localAddress[1]) {
        wgSec += `self-ip-v6 = ${wg.localAddress[1]?.split('/')[0]}\n`;
      }
      if (wg.dns) {
        wgSec += `dns-server = ${wg.dns}\n`;
      }
      wgSec += `peer = (public-key = ${wg.publicKey || ''}, allowed-ips = "0.0.0.0/0, ::/0", endpoint = ${node.server}:${node.port}, keepalive = 25)\n`;
      wgSections.push(wgSec);
    }

    if (line) {
      lines.push(line);
      nodeNames.push(name);
    }
  }

  lines.push('\n[Proxy Group]');
  if (nodeNames.length > 0) {
    lines.push(`🚀 節點選擇 = select, ⚡ 自動選擇, DIRECT, ${nodeNames.join(', ')}`);
    lines.push(`⚡ 自動選擇 = url-test, ${nodeNames.join(', ')}, url=http://www.gstatic.com/generate_204, interval=300, tolerance=50`);
  } else {
    lines.push('🚀 節點選擇 = select, DIRECT');
    lines.push('⚡ 自動選擇 = select, DIRECT');
  }
  lines.push('🐟 漏網之魚 = select, 🚀 節點選擇, DIRECT');

  lines.push('\n[Rule]');
  lines.push('GEOIP,CN,DIRECT');
  lines.push('FINAL,🐟 漏網之魚\n');

  if (wgSections.length > 0) {
    lines.push(wgSections.join('\n'));
  }

  return lines.join('\n');
}

export function toQuantumultX(nodes: ProxyNode[]): string {
  const lines: string[] = [];

  for (const node of nodes) {
    const name = node.name.replace(/[,=]/g, '').trim();

    if (node.type === 'shadowsocks') {
      lines.push(`shadowsocks=${node.server}:${node.port}, method=${node.cipher}, password=${node.password}, fast-open=false, udp-relay=true, tag=${name}`);
    } else if (node.type === 'trojan') {
      lines.push(`trojan=${node.server}:${node.port}, password=${node.password}, over-tls=true, tls-host=${node.sni || node.server}, fast-open=false, udp-relay=true, tag=${name}`);
    } else if (node.type === 'vmess') {
      let vmessLine = `vmess=${node.server}:${node.port}, method=none, password=${node.uuid}, fast-open=false, udp-relay=true, tag=${name}`;
      if (node.tls) vmessLine += `, over-tls=true, tls-host=${node.sni || node.server}`;
      if (node.network === 'ws') vmessLine += `, obfs=ws, obfs-uri=${node.wsPath || '/'}`;
      lines.push(vmessLine);
    } else if (node.type === 'vless') {
      let vlessLine = `vless=${node.server}:${node.port}, method=none, password=${node.uuid}, fast-open=false, udp-relay=true, tag=${name}`;
      if (node.tls) vlessLine += `, over-tls=true, tls-host=${node.sni || node.server}`;
      if (node.network === 'ws') {
        vlessLine += `, obfs=ws, obfs-uri=${node.wsPath || '/'}`;
        if (node.wsHeaders?.Host) vlessLine += `, obfs-host=${node.wsHeaders.Host}`;
      }
      lines.push(vlessLine);
    } else if (node.type === 'hysteria2') {
      lines.push(`hysteria2=${node.server}:${node.port}, password=${node.password}, tls-host=${node.sni || node.server}, skip-cert-verify=${node.skipCertVerify ? 'true' : 'false'}, tag=${name}`);
    }
  }

  if (lines.length === 0) {
    return '# 未在該訂閱中找到相容的節點';
  }

  return lines.join('\n');
}

export function toLoon(nodes: ProxyNode[]): string {
  const lines: string[] = ['[Proxy]'];

  for (const node of nodes) {
    const name = node.name.replace(/[,=]/g, '').trim();
    if (node.type === 'shadowsocks') {
      lines.push(`${name} = Shadowsocks,${node.server},${node.port},${node.cipher},"${node.password}",fast-open=false,udp=true`);
    } else if (node.type === 'trojan') {
      lines.push(`${name} = Trojan,${node.server},${node.port},"${node.password}",sni=${node.sni || node.server},skip-cert-verify=${node.skipCertVerify ? 'true' : 'false'},udp=true`);
    } else if (node.type === 'vless') {
      let l = `${name} = Vless,${node.server},${node.port},"${node.uuid}",tls=${node.tls ? 'true' : 'false'},sni=${node.sni || node.server},skip-cert-verify=${node.skipCertVerify ? 'true' : 'false'},udp=true`;
      if (node.network === 'ws') l += `,transport=ws,path=${node.wsPath || '/'}`;
      lines.push(l);
    } else if (node.type === 'vmess') {
      let v = `${name} = vmess,${node.server},${node.port},auto,"${node.uuid}",fast-open=false,udp=true`;
      if (node.tls) v += `,over-tls=true,tls-name=${node.sni || node.server}`;
      if (node.network === 'ws') v += `,transport=ws,path=${node.wsPath || '/'}`;
      lines.push(v);
    } else if (node.type === 'hysteria2') {
      lines.push(`${name} = Hysteria2,${node.server},${node.port},password=${node.password},sni=${node.sni || node.server},skip-cert-verify=${node.skipCertVerify ? 'true' : 'false'},udp=true`);
    }
  }

  return lines.join('\n');
}

````

## File: src/generators/singbox.ts
````ts
// src/generators/singbox.ts
import { Env, ProxyNode } from '../types';
import { REMOTE_CONFIG, FALLBACK_SINGBOX_RULES } from '../config/rules';
import { isIpAddress, stripJsonComments, fetchTemplateDirect } from './common';

const SKIP_NODE_INJECTION_TAGS = new Set(['🏠 私有網絡', '🛑 廣告攔截']);
const BUILTIN_ONLY_OUTBOUNDS = new Set(['direct', 'DIRECT', 'reject', 'REJECT', 'block']);

export async function toSingBoxWithTemplate(
  nodes: ProxyNode[],
  _env?: Env,
  forceRefresh = false
): Promise<string> {
  const text = await fetchTemplateDirect(REMOTE_CONFIG.singbox, FALLBACK_SINGBOX_RULES, forceRefresh);
  const config = JSON.parse(stripJsonComments(text));

  if (!config.http_clients || !Array.isArray(config.http_clients) || config.http_clients.length === 0) {
    config.http_clients = [{ tag: 'default' }];
  } else {
    config.http_clients.forEach((hc: Record<string, unknown>) => {
      if (hc.detour === 'direct' || hc.detour === 'DIRECT') {
        delete hc.detour;
      }
    });
  }

  if (config.dns) {
    config.dns.final = 'remote-dns';
    if (Array.isArray(config.dns.servers)) {
      config.dns.servers = config.dns.servers.filter((s: Record<string, unknown>) => s.type !== 'rcode');
      config.dns.servers.forEach((s: Record<string, unknown>) => {
        if (s.detour === 'direct' || s.detour === 'DIRECT') delete s.detour;
      });
    }
    if (Array.isArray(config.dns.rules)) {
      config.dns.rules = config.dns.rules.filter((r: Record<string, unknown>) => !('outbound' in r));
    }

    const nodesWithCustomDoh = nodes.filter(n => n.ech && n.echDoh && /^https?:\/\//i.test(n.echDoh));
    if (nodesWithCustomDoh.length > 0) {
      const dohMap = new Map<string, string>();
      for (const n of nodesWithCustomDoh) {
        // 核心防呆：若未指定 ECH 查詢域名，一律指向 Cloudflare 官方 ECH 專用密鑰域名 cloudflare-ech.com
        const domain = n.echQueryServerName && !isIpAddress(n.echQueryServerName)
          ? n.echQueryServerName
          : 'cloudflare-ech.com';
        const dohUrl = n.echDoh!;
        if (!dohMap.has(domain)) {
          dohMap.set(domain, dohUrl);
        }
      }

      for (const [domain, dohUrl] of dohMap.entries()) {
        let serverHost = dohUrl;
        let serverPath = '/dns-query';
        let serverPort: number | undefined = undefined;
        try {
          const u = new URL(dohUrl);
          serverHost = u.hostname;
          serverPath = `${u.pathname || '/dns-query'}${u.search}`;
          if (u.port) {
            serverPort = parseInt(u.port, 10) || undefined;
          }
        } catch {}

        const tag = `ech-doh-${domain.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
        if (!config.dns.servers.some((s: Record<string, unknown>) => s.tag === tag)) {
          const dnsServerObj: Record<string, unknown> = {
            tag,
            type: 'https',
            server: serverHost,
            domain_resolver: 'system-dns'
          };
          if (serverPort) {
            dnsServerObj.server_port = serverPort;
          }
          if (serverPath && serverPath !== '/') {
            dnsServerObj.path = serverPath;
          }
          config.dns.servers.push(dnsServerObj);
        }

        const alreadyExists = config.dns.rules.some((r: Record<string, unknown>) => {
          const doms = r.domain as string[] | undefined;
          return Array.isArray(doms) && doms.includes(domain) && r.server === tag;
        });

        if (!alreadyExists) {
          config.dns.rules.unshift({
            domain: [domain],
            domain_suffix: [domain],
            server: tag
          });
        }
      }
    }

    // 遍歷所有 DNS 伺服器，確保域名地址均帶有 domain_resolver (Sing-Box 1.14+ 強制規範)
    if (Array.isArray(config.dns.servers)) {
      config.dns.servers.forEach((s: Record<string, unknown>) => {
        if (s.server && typeof s.server === 'string' && !isIpAddress(s.server)) {
          if (!s.domain_resolver) {
            s.domain_resolver = 'system-dns';
          }
        }
      });
    }
  }

  if (!config.route) config.route = {};
  config.route.default_domain_resolver = 'system-dns';
  config.route.default_http_client = 'default';

  if (Array.isArray(config.route.rule_set)) {
    config.route.rule_set.forEach((rs: Record<string, unknown>) => {
      delete rs.download_detour;
    });
  }

  if (Array.isArray(config.inbounds)) {
    config.inbounds.forEach((ib: Record<string, unknown>) => {
      delete ib.sniff;
      delete ib.sniff_override_destination;
      delete ib.domain_strategy;
    });
  }

  const outbounds: Record<string, unknown>[] = [];
  const endpoints: Record<string, unknown>[] = [];
  const allNodeTags: string[] = [];

  nodes.forEach(n => {
    allNodeTags.push(n.name);

    if (n.type === 'wireguard' && n.wireguard) {
      const wg = n.wireguard;
      const peerObj: Record<string, unknown> = {
        address: n.server,
        port: n.port,
        public_key: wg.publicKey,
        allowed_ips: ['0.0.0.0/0', '::/0']
      };
      if (wg.presharedKey) peerObj.pre_shared_key = wg.presharedKey;
      if (wg.reserved && wg.reserved.length > 0) peerObj.reserved = wg.reserved;

      endpoints.push({
        type: 'wireguard',
        tag: n.name,
        address: wg.localAddress,
        private_key: wg.privateKey,
        peers: [peerObj],
        mtu: wg.mtu || 1420
      });
    } else {
      const obj = JSON.parse(JSON.stringify(n.singboxObj));
      if (obj.transport?.type === 'ws' && obj.tls?.enabled === true && (!obj.tls.alpn || obj.tls.alpn.length === 0)) {
        obj.tls.alpn = ['http/1.1'];
      }

      if (n.ech && obj.tls) {
        const echObj: Record<string, unknown> = { enabled: true };
        // 核心防呆：在 outbound 裡明確宣告 query_server_name 為 cloudflare-ech.com
        const queryDomain = n.echQueryServerName && !isIpAddress(n.echQueryServerName)
          ? n.echQueryServerName
          : 'cloudflare-ech.com';
        echObj.query_server_name = queryDomain;
        obj.tls.ech = echObj;
      }

      outbounds.push(obj);
    }
  });

  if (endpoints.length > 0) {
    if (!config.endpoints || !Array.isArray(config.endpoints)) {
      config.endpoints = [];
    }
    config.endpoints.push(...endpoints);
  }

  if (!Array.isArray(config.outbounds)) config.outbounds = [];
  config.outbounds.push(...outbounds);

  config.outbounds.forEach((out: Record<string, unknown>) => {
    if (out.type === 'selector' || out.type === 'urltest') {
      const groupTag = String(out.tag || '');
      if (SKIP_NODE_INJECTION_TAGS.has(groupTag)) return;

      if (!Array.isArray(out.outbounds)) out.outbounds = [];
      const arr = out.outbounds as string[];
      if (arr.length > 0 && arr.every(item => BUILTIN_ONLY_OUTBOUNDS.has(item))) {
        return;
      }

      allNodeTags.forEach(tag => {
        if (!arr.includes(tag)) arr.push(tag);
      });
    }
  });

  return JSON.stringify(config, null, 2);
}

````

## File: src/generators/index.ts
````ts
// src/generators/index.ts
export { toRawLinks, toBase64 } from './uri';
export { toSingBoxWithTemplate } from './singbox';
export { toClashWithTemplate } from './clash';
export { toHonk } from './honk';
export { toSurge, toQuantumultX, toLoon } from './legacy';

````

## File: src/generators/uri.ts
````ts
// src/generators/uri.ts
import { ProxyNode } from '../types';
import { utf8ToBase64 } from '../utils';

function formatHost(host: string): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

function buildWsPathWithEarlyData(wsPath: string | undefined, earlyDataLength: number | undefined): string {
  const basePath = wsPath || '/';
  if (!earlyDataLength || earlyDataLength <= 0) return basePath;
  if (/[?&]ed=[0-9]+/i.test(basePath)) return basePath;
  const sep = basePath.includes('?') ? '&' : '?';
  return `${basePath}${sep}ed=${earlyDataLength}`;
}

export function toRawLinks(nodes: ProxyNode[]): string {
  const links = nodes
    .map(node => {
      try {
        const host = formatHost(node.server);

        if (node.type === 'vless') {
          const params = new URLSearchParams();
          params.set('encryption', 'none');
          params.set('security', node.reality ? 'reality' : node.tls ? 'tls' : 'none');
          params.set('type', node.network || 'tcp');
          if (node.flow) params.set('flow', node.flow);
          if (node.tls || node.reality) {
            if (node.sni) params.set('sni', node.sni);
            if (node.fingerprint) params.set('fp', node.fingerprint);
            if (node.alpn && node.alpn.length > 0) params.set('alpn', node.alpn.join(','));
            if (node.skipCertVerify) params.set('allowInsecure', '1');
            if (node.ech) {
              if (node.echDoh && node.echQueryServerName) {
                params.set('ech', `${node.echQueryServerName}+${node.echDoh}`);
              } else if (node.echDoh) {
                params.set('ech', node.echDoh);
              } else if (node.echQueryServerName) {
                params.set('ech', node.echQueryServerName);
              } else {
                params.set('ech', '1');
              }
            }
          }
          if (node.reality) {
            params.set('pbk', node.reality.publicKey);
            params.set('sid', node.reality.shortId);
            if (node.reality.spiderX) params.set('spx', node.reality.spiderX);
          }
          if (node.network === 'ws') {
            params.set('path', buildWsPathWithEarlyData(node.wsPath, node.earlyDataLength));
            if (node.wsHeaders?.Host) params.set('host', node.wsHeaders.Host);
          }
          if (node.network === 'xhttp' || node.network === 'splithttp') {
            if (node.xhttpPath) params.set('path', node.xhttpPath);
            if (node.xhttpHost) params.set('host', node.xhttpHost);
            if (node.xhttpMode) params.set('mode', node.xhttpMode);
          }
          if (node.network === 'grpc' && node.grpcServiceName) {
            params.set('serviceName', node.grpcServiceName);
          }
          return `vless://${encodeURIComponent(node.uuid || '')}@${host}:${node.port}?${params.toString()}#${encodeURIComponent(node.name)}`;
        }
        if (node.type === 'hysteria2') {
          const params = new URLSearchParams();
          if (node.sni) params.set('sni', node.sni);
          if (node.obfs) {
            params.set('obfs', node.obfs);
            if (node.obfsPassword) params.set('obfs-password', node.obfsPassword);
          }
          if (node.skipCertVerify) params.set('insecure', '1');
          return `hysteria2://${encodeURIComponent(node.password || '')}@${host}:${node.port}?${params.toString()}#${encodeURIComponent(node.name)}`;
        }
        if (node.type === 'vmess') {
          const vmessPath =
            node.network === 'ws'
              ? buildWsPathWithEarlyData(node.wsPath, node.earlyDataLength)
              : node.wsPath || '';
          const vmessObj = {
            v: '2',
            ps: node.name,
            add: node.server,
            port: node.port,
            id: node.uuid,
            aid: (node.clashObj as Record<string, unknown>)?.alterId || 0,
            scy: node.cipher || 'auto',
            net: node.network,
            type: 'none',
            host: node.wsHeaders?.Host || '',
            path: vmessPath,
            tls: node.tls ? 'tls' : '',
            sni: node.sni || ''
          };
          return 'vmess://' + utf8ToBase64(JSON.stringify(vmessObj));
        }
        if (node.type === 'shadowsocks') {
          const method = encodeURIComponent(node.cipher || '');
          const pass = encodeURIComponent(node.password || '');
          const params = new URLSearchParams();
          if (node.tls) {
            params.set('security', 'tls');
            if (node.sni) params.set('sni', node.sni);
            if (node.alpn) params.set('alpn', node.alpn.join(','));
            if (node.fingerprint) params.set('fp', node.fingerprint);
            if (node.ech) {
              if (node.echDoh && node.echQueryServerName) {
                params.set('ech', `${node.echQueryServerName}+${node.echDoh}`);
              } else if (node.echDoh) {
                params.set('ech', node.echDoh);
              } else if (node.echQueryServerName) {
                params.set('ech', node.echQueryServerName);
              } else {
                params.set('ech', '1');
              }
            }
            params.set('type', node.network || 'tcp');
          }
          const clashPlugin = (node.clashObj as Record<string, unknown>)?.plugin as string | undefined;
          if (clashPlugin && !node.tls) {
            const pluginOpts = (node.clashObj as Record<string, unknown>)?.['plugin-opts'] as Record<string, string> | undefined;
            const optStr = pluginOpts ? ';' + new URLSearchParams(pluginOpts).toString().replace(/&/g, ';') : '';
            params.set('plugin', clashPlugin + optStr);
          }
          const query = params.toString();
          return `ss://${method}:${pass}@${host}:${node.port}${query ? '/?' + query : ''}#${encodeURIComponent(node.name)}`;
        }
        if (node.type === 'tuic') {
          const params = new URLSearchParams();
          if (node.sni) params.set('sni', node.sni);
          if (node.congestion_control) params.set('congestion_control', node.congestion_control);
          if (node.udp_relay_mode) params.set('udp_relay_mode', node.udp_relay_mode);
          if (node.alpn && node.alpn.length > 0) params.set('alpn', node.alpn.join(','));
          if (node.skipCertVerify) params.set('allow_insecure', '1');
          return `tuic://${encodeURIComponent(node.uuid || '')}:${encodeURIComponent(node.password || '')}@${host}:${node.port}?${params.toString()}#${encodeURIComponent(node.name)}`;
        }
        if (node.type === 'anytls') {
          const params = new URLSearchParams();
          params.set('security', 'tls');
          if (node.sni) params.set('sni', node.sni);
          params.set('insecure', node.skipCertVerify ? '1' : '0');
          if (node.fingerprint) params.set('fp', node.fingerprint);
          if (node.alpn && node.alpn.length > 0) params.set('alpn', node.alpn.join(','));
          params.set('type', 'tcp');
          return `anytls://${encodeURIComponent(node.password || '')}@${host}:${node.port}?${params.toString()}#${encodeURIComponent(node.name)}`;
        }
        if (node.type === 'trojan') {
          const params = new URLSearchParams();
          if (node.sni) params.set('sni', node.sni);
          if (node.skipCertVerify) params.set('allowInsecure', '1');
          if (node.ech) {
            if (node.echDoh && node.echQueryServerName) {
              params.set('ech', `${node.echQueryServerName}+${node.echDoh}`);
            } else if (node.echDoh) {
              params.set('ech', node.echDoh);
            } else if (node.echQueryServerName) {
              params.set('ech', node.echQueryServerName);
            } else {
              params.set('ech', '1');
            }
          }
          return `trojan://${encodeURIComponent(node.password || '')}@${host}:${node.port}?${params.toString()}#${encodeURIComponent(node.name)}`;
        }
        if (node.type === 'wireguard' && node.wireguard) {
          const wg = node.wireguard;
          const cleanIp = wg.localAddress[0]?.split('/')[0] || '10.2.0.2';
          const params = new URLSearchParams();
          params.set('publickey', wg.publicKey || '');
          params.set('privatekey', wg.privateKey || '');
          params.set('ip', cleanIp);
          params.set('address', cleanIp);
          if (wg.dns) params.set('dns', wg.dns);
          if (wg.presharedKey) params.set('presharedkey', wg.presharedKey);
          params.set('mtu', String(wg.mtu || 1420));
          params.set('keepalive', '25');
          return `wireguard://${host}:${node.port}?${params.toString()}#${encodeURIComponent(node.name)}`;
        }
        if (node.type === 'masque' && node.masque) {
          const m = node.masque;
          const params = new URLSearchParams();
          params.set('public_key', m.publicKey);
          if (m.localIpv4) params.set('ip', m.localIpv4.split('/')[0]);
          if (m.localIpv6) params.set('ipv6', m.localIpv6.split('/')[0]);
          if (m.mtu) params.set('mtu', String(m.mtu));
          if (m.uri) params.set('uri', m.uri);
          if (m.sni) params.set('sni', m.sni);

          const cc = m.congestion_controller || 'bbr';
          params.set('cca', cc);
          params.set('cc', cc);
          params.set('congestion_control', cc);
          params.set('congestion_controller', cc);
          params.set('congestion-controller', cc);

          if (m.dns && m.dns.length > 0) params.set('dns', m.dns.join(','));
          return `masque://${encodeURIComponent(m.privateKey)}@${host}:${node.port}?${params.toString()}#${encodeURIComponent(node.name)}`;
        }
        return null;
      } catch {
        return null;
      }
    })
    .filter((l): l is string => Boolean(l));

  return links.join('\n');
}

export function toBase64(nodes: ProxyNode[]): string {
  const rawLinks = toRawLinks(nodes);
  return utf8ToBase64(rawLinks);
}

````

## File: src/generators/common.ts
````ts
// src/generators/common.ts
export function isIpAddress(str: string): boolean {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(str) || str.includes(':');
}

// 防禦性濾網：安全過濾 JSON 字串中意外存在的單行與多行註解，防止 JSON.parse 報錯
export function stripJsonComments(jsonStr: string): string {
  return jsonStr.replace(/\\"|"(?:\\"|[^"])*"|(\/\/.*|\/\*[\s\S]*?\*\/)/g, (match, group) => {
    return group ? '' : match;
  });
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

// 具備 Cloudflare 60 秒邊緣快取與 4 秒超時降級的遠端模板直讀（帶 ?force=1 可強制穿透刷新）
export async function fetchTemplateDirect(
  url: string,
  fallbackStr: string,
  forceRefresh = false
): Promise<string> {
  const edgeCache = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }).default : undefined;
  const cacheKey = new Request(url, { method: 'GET' });

  if (!forceRefresh && edgeCache) {
    try {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        return await cached.text();
      }
    } catch {}
  }

  try {
    const sep = url.includes('?') ? '&' : '?';
    const fetchUrl = forceRefresh ? `${url}${sep}t=${Date.now()}` : url;
    const resp = await fetchWithTimeout(
      fetchUrl,
      { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } },
      4000
    );
    if (resp.ok) {
      const text = await resp.text();
      if (edgeCache && text.trim()) {
        try {
          await edgeCache.put(
            cacheKey,
            new Response(text, {
              headers: {
                'Content-Type': 'text/plain; charset=utf-8',
                'Cache-Control': 'public, max-age=60'
              }
            })
          );
        } catch {}
      }
      return text;
    }
  } catch {}

  return fallbackStr;
}

````

## File: src/generators/clash.ts
````ts
// src/generators/clash.ts
import yaml from 'js-yaml';
import { Env, ProxyNode } from '../types';
import { REMOTE_CONFIG, FALLBACK_CLASH_RULES } from '../config/rules';
import { isIpAddress, fetchTemplateDirect } from './common';

const SKIP_NODE_INJECTION_GROUPS = new Set(['🏠 私有網絡', '🛑 廣告攔截']);
const BUILTIN_ONLY_PROXIES = new Set(['DIRECT', 'REJECT']);

export async function toClashWithTemplate(
  nodes: ProxyNode[],
  _env?: Env,
  forceRefresh = false
): Promise<string> {
  const text = await fetchTemplateDirect(REMOTE_CONFIG.clash, FALLBACK_CLASH_RULES, forceRefresh);
  const config = yaml.load(text) as Record<string, unknown>;

  const proxies = nodes.map(n => {
    const obj = JSON.parse(JSON.stringify(n.clashObj));

    if (n.ech) {
      const echOpts: Record<string, unknown> = { enable: true };
      const queryDomain = n.echQueryServerName && !isIpAddress(n.echQueryServerName)
        ? n.echQueryServerName
        : 'cloudflare-ech.com';
      echOpts['query-server-name'] = queryDomain;
      obj['ech-opts'] = echOpts;
    }

    return obj as Record<string, unknown>;
  });
  const proxyNames = proxies.map(p => p.name as string);

  if (!Array.isArray(config.proxies)) config.proxies = [];
  config.proxies.push(...proxies);

  if (Array.isArray(config['proxy-groups'])) {
    const groups = config['proxy-groups'] as Array<Record<string, unknown>>;

    groups.forEach(group => {
      const groupName = String(group.name || '');
      if (SKIP_NODE_INJECTION_GROUPS.has(groupName)) return;

      if (!Array.isArray(group.proxies)) group.proxies = [];
      const arr = group.proxies as string[];
      if (arr.length > 0 && arr.every(item => BUILTIN_ONLY_PROXIES.has(item))) {
        return;
      }

      proxyNames.forEach(name => {
        if (!arr.includes(name)) arr.push(name);
      });
    });
  }

  const nodesWithCustomDoh = nodes.filter(n => n.ech && n.echDoh && /^https?:\/\//i.test(n.echDoh));
  if (nodesWithCustomDoh.length > 0 && config.dns && typeof config.dns === 'object') {
    const dnsObj = config.dns as Record<string, unknown>;
    if (!dnsObj['nameserver-policy'] || typeof dnsObj['nameserver-policy'] !== 'object') {
      dnsObj['nameserver-policy'] = {};
    }
    const policy = dnsObj['nameserver-policy'] as Record<string, string[]>;

    const hasProxyServerNs =
      Array.isArray(dnsObj['proxy-server-nameserver']) && dnsObj['proxy-server-nameserver'].length > 0;
    if (
      hasProxyServerNs &&
      (!dnsObj['proxy-server-nameserver-policy'] || typeof dnsObj['proxy-server-nameserver-policy'] !== 'object')
    ) {
      dnsObj['proxy-server-nameserver-policy'] = {};
    }
    const proxyPolicy = dnsObj['proxy-server-nameserver-policy'] as Record<string, string[]> | undefined;

    for (const n of nodesWithCustomDoh) {
      const domain = n.echQueryServerName && !isIpAddress(n.echQueryServerName)
        ? n.echQueryServerName
        : 'cloudflare-ech.com';
      policy[domain] = [n.echDoh!];
      if (proxyPolicy) {
        proxyPolicy[domain] = [n.echDoh!];
      }
    }
  }

  return yaml.dump(config, { indent: 2, noRefs: true });
}

````

## File: src/routes/argo.ts
````ts
// src/routes/argo.ts
import { Env, ProxyNode } from '../types';
import { utf8ToBase64 } from '../utils';
import { loadNodes } from '../services/node-loader';

function escapeBashDoubleQuoted(val: string): string {
  return val
    .replace(/[\r\n\0]/g, '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$')
    .replace(/`/g, '\\`');
}

function replaceAllTokens(template: string, token: string, value: string): string {
  return template.split(token).join(escapeBashDoubleQuoted(value));
}

function formatHost(host: string): string {
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

async function getArgoScriptFromGithub(
  node: ProxyNode,
  port: string,
  token: string,
  domain: string
): Promise<string> {
  const GITHUB_TEMPLATE_URL = `https://raw.githubusercontent.com/sammy0101/cf-sub-converter/main/argo.sh?t=${Date.now()}`;
  let template = '';

  try {
    const res = await fetch(GITHUB_TEMPLATE_URL, { headers: { 'User-Agent': 'v2rayNG/1.8.5' } });
    if (res.ok) {
      template = await res.text();
    } else {
      throw new Error('GitHub Fetch Failed');
    }
  } catch {
    template = `#!/bin/bash
if ! command -v cloudflared &> /dev/null; then
  curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o /usr/local/bin/cloudflared
  chmod +x /usr/local/bin/cloudflared
fi
cloudflared tunnel --url http://127.0.0.1:{{VLESS_PORT}}
`;
  }

  const vlessType = node.network || 'ws';
  const vlessPath = node.wsPath || '/';
  const argoNodeName = `${node.name}_Argo`;
  const isTls = node.tls ? 'true' : 'false';
  const realHost = node.wsHeaders?.Host || node.sni || node.server;
  const safePort = String(parseInt(port, 10) || 8080);

  let rendered = template;
  rendered = replaceAllTokens(rendered, '{{NODE_TYPE}}', node.type);
  rendered = replaceAllTokens(rendered, '{{VLESS_UUID}}', node.uuid || '');
  rendered = replaceAllTokens(rendered, '{{VLESS_PATH}}', vlessPath);
  rendered = replaceAllTokens(rendered, '{{VLESS_TYPE}}', vlessType);
  rendered = replaceAllTokens(rendered, '{{VLESS_PORT}}', safePort);
  rendered = replaceAllTokens(rendered, '{{NODE_NAME}}', argoNodeName);
  rendered = replaceAllTokens(rendered, '{{TUNNEL_TOKEN}}', token.trim());
  rendered = replaceAllTokens(rendered, '{{CUSTOM_DOMAIN}}', domain.trim());
  rendered = replaceAllTokens(rendered, '{{VLESS_TLS}}', isTls);
  rendered = replaceAllTokens(rendered, '{{ORIGIN_HOST}}', realHost);
  return rendered;
}

export async function handleArgoRoutes(
  request: Request,
  env: Env,
  url: URL
): Promise<Response | null> {
  if (request.method === 'GET' && url.pathname.startsWith('/argo/sh/')) {
    const scriptId = url.pathname.split('/').pop();
    if (env.SUB_CACHE && scriptId) {
      const script = await env.SUB_CACHE.get(`script:${scriptId}`);
      if (script) {
        return new Response(script, {
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Access-Control-Allow-Origin': '*'
          }
        });
      }
    }
    return new Response('# 錯誤: 該腳本不存在或已過期，請重新在網頁上生成。\nexit 1\n', {
      status: 404,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
    });
  }

  if (request.method === 'POST' && (url.pathname === '/api/parse-vless' || url.pathname === '/api/parse-argo')) {
    try {
      const body = (await request.json()) as { url?: string };
      const rawUrl = body.url || '';
      if (!rawUrl.trim()) {
        return new Response(JSON.stringify({ error: '請輸入有效的節點內容' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      const allNodes = await loadNodes(rawUrl);
      const argoCompatibleNodes = allNodes
        .filter(n => n.type === 'vless' || n.type === 'vmess')
        .map((n, idx) => ({
          index: idx,
          name: n.name,
          server: n.server,
          port: n.port,
          type: n.type,
          host: n.wsHeaders?.Host || n.sni || n.server
        }));

      return new Response(JSON.stringify(argoCompatibleNodes), {
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return new Response(JSON.stringify({ error: msg }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }

  if (request.method === 'POST' && url.pathname === '/api/argo-generate') {
    try {
      const body = (await request.json()) as {
        url?: string;
        indices?: number[];
        port?: string;
        cleanIp?: string;
        token?: string;
        domain?: string;
      };

      const rawUrl = body.url || '';
      const selectedIndices = body.indices || [];
      const port = body.port || '8080';
      const cleanIp = (body.cleanIp || '').trim();
      const token = body.token || '';
      const domain = body.domain || '';

      if (!rawUrl.trim() || selectedIndices.length === 0) {
        return new Response(JSON.stringify({ error: '無效的參數或未選擇節點' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      const allNodes = await loadNodes(rawUrl);
      const compatibleNodes = allNodes.filter(n => n.type === 'vless' || n.type === 'vmess');
      const selectedPairs = selectedIndices
        .map(idx => ({ originalIndex: idx, node: compatibleNodes[idx] }))
        .filter((item): item is { originalIndex: number; node: ProxyNode } => Boolean(item.node));

      if (selectedPairs.length === 0) {
        return new Response(JSON.stringify({ error: '找不到對應的節點索引' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      const scriptParts: string[] = [];
      const generatedNodesData: Array<{ originalIndex: number; link: string }> = [];
      const isFixedTunnel = Boolean(token.trim() && domain.trim());

      for (let i = 0; i < selectedPairs.length; i++) {
        const { originalIndex, node } = selectedPairs[i];

        // 固定隧道僅有一個全域 cloudflared 服務實例，避免重複卸載與安裝
        if (!isFixedTunnel || i === 0) {
          scriptParts.push(await getArgoScriptFromGithub(node, port, token, domain));
        }

        const targetDomain = isFixedTunnel
          ? domain.trim()
          : '請在VPS執行一鍵安裝腳本獲取臨時域名.trycloudflare.com';
        const connectionServer = formatHost(cleanIp || targetDomain);
        const argoNodeName = `${node.name}_Argo${cleanIp ? '_優選' : ''}`;

        let argoLink = '';
        if (node.type === 'vless') {
          const params = new URLSearchParams({
            encryption: 'none',
            security: 'tls',
            type: node.network || 'ws',
            host: targetDomain,
            sni: targetDomain,
            path: node.wsPath || '/'
          });
          argoLink = `vless://${encodeURIComponent(node.uuid || '')}@${connectionServer}:443?${params.toString()}#${encodeURIComponent(argoNodeName)}`;
        } else {
          const vmessObj = {
            v: '2',
            ps: argoNodeName,
            add: cleanIp || targetDomain,
            port: 443,
            id: node.uuid,
            aid: 0,
            scy: 'auto',
            net: node.network || 'ws',
            type: 'none',
            host: targetDomain,
            path: node.wsPath || '/',
            tls: 'tls',
            sni: targetDomain
          };
          argoLink = 'vmess://' + utf8ToBase64(JSON.stringify(vmessObj));
        }

        generatedNodesData.push({ originalIndex, link: argoLink });
      }

      const scripts = scriptParts.join('\n\n');
      let scriptId = '';
      if (env.SUB_CACHE) {
        scriptId = crypto.randomUUID();
        await env.SUB_CACHE.put('script:' + scriptId, scripts, { expirationTtl: 3600 });
      }

      return new Response(
        JSON.stringify({
          scriptId,
          argoNodes: generatedNodesData
        }),
        {
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        }
      );
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return new Response(JSON.stringify({ error: msg }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }

  return null;
}

````

## File: src/routes/admin.ts
````ts
// src/routes/admin.ts
import { Env, OperationLogEntry, TgConfig } from '../types';
import { hasPasswordConfigured, checkAuth } from '../services/auth';
import { LOGS_KEY, getClientMeta, formatUtc8Time, appendOperationLog } from '../services/audit';
import {
  TG_CONFIG_KEY,
  getStoredTgConfig,
  toPublicTgView,
  postTelegramMessage,
  escapeHtmlForTg
} from '../services/telegram';

export async function handleAdminRoutes(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  url: URL
): Promise<Response | null> {
  // --- Telegram 通知設定 API ---
  if (url.pathname === '/tg-config') {
    if (!hasPasswordConfigured(env)) {
      return new Response(
        JSON.stringify({ error: '未設定管理密碼 (PAGE_PASSWORD)，禁止存取通知設定', unconfigured: true }),
        {
          status: 403,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }
    if (!checkAuth(request, env)) {
      if ((request.headers.get('X-Password') || '').trim() !== '') {
        await appendOperationLog(request, env, '登入失敗', ctx);
      }
      return new Response(JSON.stringify({ error: '密碼錯誤或未授權', locked: true }), {
        status: 401,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }

    if (request.method === 'GET') {
      const cfg = await getStoredTgConfig(env);
      return new Response(JSON.stringify(toPublicTgView(cfg)), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }

    if (request.method === 'POST') {
      try {
        const body = (await request.json()) as { enabled?: boolean; botToken?: string; chatId?: string };
        const existing = await getStoredTgConfig(env);

        const rawToken = typeof body.botToken === 'string' ? body.botToken.trim() : '';
        const nextToken = rawToken && !rawToken.includes('***') ? rawToken : existing.botToken;
        const nextChatId = typeof body.chatId === 'string' ? body.chatId.trim() : existing.chatId;
        const nextEnabled = typeof body.enabled === 'boolean' ? body.enabled : existing.enabled;

        if (nextEnabled && (!nextToken || !nextChatId)) {
          return new Response(JSON.stringify({ error: '請先填寫有效的 Bot Token 與 Chat ID 後再啟用通知' }), {
            status: 400,
            headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
          });
        }

        const updated: TgConfig = {
          enabled: nextEnabled,
          botToken: nextToken,
          chatId: nextChatId
        };

        if (env.SUB_CACHE) {
          await env.SUB_CACHE.put(TG_CONFIG_KEY, JSON.stringify(updated));
        }

        return new Response(JSON.stringify(toPublicTgView(updated)), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Access-Control-Allow-Origin': '*'
          }
        });
      } catch {
        return new Response(JSON.stringify({ error: '儲存 Telegram 設定失敗' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }
    }

    if (request.method === 'DELETE') {
      if (env.SUB_CACHE) {
        await env.SUB_CACHE.delete(TG_CONFIG_KEY);
      }
      return new Response(JSON.stringify(toPublicTgView({ enabled: false, botToken: '', chatId: '' })), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }
  }

  // --- Telegram 測試訊息發送 API ---
  if (request.method === 'POST' && url.pathname === '/tg-test') {
    if (!hasPasswordConfigured(env)) {
      return new Response(JSON.stringify({ ok: false, error: '未設定管理密碼 (PAGE_PASSWORD)' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
    if (!checkAuth(request, env)) {
      if ((request.headers.get('X-Password') || '').trim() !== '') {
        await appendOperationLog(request, env, '登入失敗', ctx);
      }
      return new Response(JSON.stringify({ ok: false, error: '密碼錯誤或未授權' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    try {
      const body = (await request.json()) as { botToken?: string; chatId?: string };
      const existing = await getStoredTgConfig(env);
      const rawToken = typeof body.botToken === 'string' ? body.botToken.trim() : '';
      const tokenToUse = rawToken && !rawToken.includes('***') ? rawToken : existing.botToken;
      const chatIdToUse =
        typeof body.chatId === 'string' && body.chatId.trim() ? body.chatId.trim() : existing.chatId;

      if (!tokenToUse || !chatIdToUse) {
        return new Response(JSON.stringify({ ok: false, error: '請先輸入 Bot Token 與 Chat ID' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      const meta = getClientMeta(request);
      const testMsg = [
        `✅ <b>SubConverter Pro Telegram 測試通知</b>`,
        ``,
        `🎉 恭喜！您的機器人連線正常，已準備好接收即時操作通知。`,
        `🕒 <b>時間 (UTC+8)：</b><code>${escapeHtmlForTg(formatUtc8Time())}</code>`,
        `🌐 <b>測試來源 IP：</b><code>${escapeHtmlForTg(meta.ip)}</code>`,
        `📍 <b>地區：</b>${escapeHtmlForTg(meta.region)}`
      ].join('\n');

      const sendRes = await postTelegramMessage(tokenToUse, chatIdToUse, testMsg);
      if (!sendRes.ok) {
        return new Response(JSON.stringify({ ok: false, error: sendRes.error || 'Telegram API 回傳失敗' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return new Response(JSON.stringify({ ok: false, error: msg }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }

  // --- 操作日誌 API ---
  if (request.method === 'GET' && url.pathname === '/logs') {
    if (!hasPasswordConfigured(env)) {
      return new Response(
        JSON.stringify({ error: '未設定管理密碼 (PAGE_PASSWORD)，日誌 API 預設禁止公開讀取', unconfigured: true }),
        {
          status: 403,
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store, no-cache, must-revalidate',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }
    if (!checkAuth(request, env)) {
      if ((request.headers.get('X-Password') || '').trim() !== '') {
        await appendOperationLog(request, env, '登入失敗', ctx);
      }
      return new Response(JSON.stringify({ error: '密碼錯誤或未授權', locked: true }), {
        status: 401,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }
    const raw = env.SUB_CACHE ? await env.SUB_CACHE.get(LOGS_KEY) : null;
    let logs: OperationLogEntry[] = [];
    if (raw) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          logs = parsed as OperationLogEntry[];
        }
      } catch {}
    }
    return new Response(JSON.stringify(logs), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }

  if (request.method === 'DELETE' && url.pathname === '/logs') {
    if (!hasPasswordConfigured(env)) {
      return new Response(JSON.stringify({ error: '未設定 PAGE_PASSWORD，禁止操作', unconfigured: true }), {
        status: 403,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
    if (!checkAuth(request, env)) {
      if ((request.headers.get('X-Password') || '').trim() !== '') {
        await appendOperationLog(request, env, '登入失敗', ctx);
      }
      return new Response(JSON.stringify({ error: '未授權' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
    if (env.SUB_CACHE) {
      await env.SUB_CACHE.put(LOGS_KEY, '[]');
    }
    return new Response('OK', {
      status: 200,
      headers: { 'Access-Control-Allow-Origin': '*' }
    });
  }

  return null;
}

````

## File: src/routes/favs.ts
````ts
// src/routes/favs.ts
import { Env } from '../types';
import { hasPasswordConfigured, checkAuth } from '../services/auth';
import { appendOperationLog } from '../services/audit';

const FAVS_KEY = 'favorites';

const RESERVED_EXACT_KEYS = new Set([
  'favorites',
  'operation_logs',
  'tg_config',
  'sub',
  'logs',
  'favs',
  'tg-config',
  'tg-test',
  'version',
  'favicon.ico',
  'argo',
  'api'
]);

const RESERVED_PREFIXES = ['script:', 'lkg:', 'argo/', 'api/'];

function isReservedPath(name: string): boolean {
  const lower = name.trim().toLowerCase();
  if (!lower) return true;
  if (RESERVED_EXACT_KEYS.has(lower)) return true;
  if (RESERVED_PREFIXES.some(prefix => lower.startsWith(prefix))) return true;
  if (lower.includes('/') || lower.includes('?') || lower.includes('#')) return true;
  return false;
}

async function getFavs(env: Env): Promise<Array<Record<string, string>>> {
  const data = await env.SUB_CACHE.get(FAVS_KEY);
  return data ? (JSON.parse(data) as Array<Record<string, string>>) : [];
}

async function saveFavs(env: Env, favs: Array<Record<string, string>>): Promise<void> {
  await env.SUB_CACHE.put(FAVS_KEY, JSON.stringify(favs));
}

function jsonError(error: string, status: number): Response {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    }
  });
}

export async function handleFavsRoutes(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  url: URL
): Promise<Response | null> {
  if (request.method === 'POST' && url.pathname === '/save') {
    try {
      const body = (await request.json()) as {
        path?: string;
        content?: string;
        include?: string;
        exclude?: string;
        rename?: string;
        token?: string;
      };
      const cleanPath = (body.path || '').trim();
      if (!cleanPath || !body.content) return jsonError('缺少短連結名稱或節點內容', 400);
      if (isReservedPath(cleanPath)) {
        return jsonError('該短連結名稱為系統保留字或包含不合法字元 (/, ?, #)', 400);
      }

      const cleanToken = (body.token || '').trim();
      const passwordConfigured = hasPasswordConfigured(env);
      const isAdmin = checkAuth(request, env);

      // 安全防線 1：禁止未經授權透過 /save 覆蓋後台「已儲存的配置」所管理的短連結
      const favs = await getFavs(env);
      const matchedFavIdx = favs.findIndex(
        f => f.name && f.name.trim().toLowerCase() === cleanPath.toLowerCase()
      );
      if (matchedFavIdx !== -1 && passwordConfigured && !isAdmin) {
        return jsonError('該配置屬於後台管理收藏，需要管理密碼授權才可修改', 403);
      }

      // 安全防線 2：若該短連結已存在且設有 Token 保護，禁止未授權或 Token 不符的覆蓋
      const existingRaw =
        (await env.SUB_CACHE.get(cleanPath)) ||
        (cleanPath !== cleanPath.toLowerCase() ? await env.SUB_CACHE.get(cleanPath.toLowerCase()) : null);
      if (existingRaw) {
        try {
          const existingParsed = JSON.parse(existingRaw) as { token?: string };
          const existingToken = (existingParsed.token || '').trim();
          if (existingToken) {
            if (passwordConfigured && !isAdmin) {
              return jsonError('該短連結已受 Token 保護，需要管理密碼授權才可修改', 403);
            }
            if (!passwordConfigured && cleanToken !== existingToken) {
              return jsonError('Token 不符，禁止覆蓋', 403);
            }
          }
        } catch {}
      }

      const saveData = {
        content: body.content,
        include: body.include || '',
        exclude: body.exclude || '',
        rename: body.rename || '',
        token: cleanToken
      };
      const jsonStr = JSON.stringify(saveData);

      await env.SUB_CACHE.put(cleanPath, jsonStr);
      if (cleanPath !== cleanPath.toLowerCase()) {
        await env.SUB_CACHE.put(cleanPath.toLowerCase(), jsonStr);
      }

      // 若管理員已解鎖且該短連結存在於 favorites，同步更新 favorites 以避免前後端資料漂移
      if (matchedFavIdx !== -1 && (!passwordConfigured || isAdmin)) {
        favs[matchedFavIdx] = {
          name: favs[matchedFavIdx].name || cleanPath,
          url: body.content,
          include: body.include || '',
          exclude: body.exclude || '',
          rename: body.rename || '',
          token: cleanToken
        };
        await saveFavs(env, favs);
      }

      await appendOperationLog(request, env, '儲存短連結', ctx);

      return new Response('OK', {
        status: 200,
        headers: { 'Access-Control-Allow-Origin': '*' }
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return jsonError(`儲存短連結失敗: ${msg}`, 500);
    }
  }

  if (url.pathname !== '/favs') {
    return null;
  }

  if (request.method === 'GET') {
    if (!checkAuth(request, env)) {
      if ((request.headers.get('X-Password') || '').trim() !== '') {
        await appendOperationLog(request, env, '登入失敗', ctx);
      }
      return new Response(JSON.stringify({ error: '密碼錯誤或未授權', locked: true }), {
        status: 401,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Access-Control-Allow-Origin': '*'
        }
      });
    }
    if (hasPasswordConfigured(env) && request.headers.get('X-Login-Attempt') === '1') {
      await appendOperationLog(request, env, '登入後台', ctx);
    }
    const favs = await getFavs(env);
    return new Response(JSON.stringify(favs), {
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
        'Access-Control-Allow-Origin': '*'
      }
    });
  }

  if (request.method === 'POST') {
    if (!checkAuth(request, env)) {
      if ((request.headers.get('X-Password') || '').trim() !== '') {
        await appendOperationLog(request, env, '登入失敗', ctx);
      }
      return jsonError('密碼錯誤或未授權', 401);
    }
    try {
      const body = (await request.json()) as Record<string, string>;
      if (!body.name || !body.url) return jsonError('缺少配置名稱或節點內容', 400);
      const cleanName = body.name.trim();
      if (isReservedPath(cleanName)) {
        return jsonError('該配置名稱為系統保留字或包含不合法字元 (/, ?, #)', 400);
      }

      const cleanToken = (body.token || '').trim();
      const favs = await getFavs(env);
      if (favs.some(f => f.name && f.name.trim().toLowerCase() === cleanName.toLowerCase())) {
        return jsonError('已存在相同名稱的配置，請改用編輯或更換名稱', 400);
      }

      favs.push({
        name: cleanName,
        url: body.url,
        include: body.include || '',
        exclude: body.exclude || '',
        rename: body.rename || '',
        token: cleanToken
      });
      await saveFavs(env, favs);

      const syncData = JSON.stringify({
        content: body.url,
        include: body.include || '',
        exclude: body.exclude || '',
        rename: body.rename || '',
        token: cleanToken
      });
      await env.SUB_CACHE.put(cleanName, syncData);
      if (cleanName !== cleanName.toLowerCase()) {
        await env.SUB_CACHE.put(cleanName.toLowerCase(), syncData);
      }

      await appendOperationLog(request, env, '新增配置', ctx);

      return new Response('OK', { status: 200, headers: { 'Access-Control-Allow-Origin': '*' } });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return jsonError(`新增配置寫入 KV 失敗: ${msg}`, 500);
    }
  }

  if (request.method === 'PUT') {
    if (!checkAuth(request, env)) {
      if ((request.headers.get('X-Password') || '').trim() !== '') {
        await appendOperationLog(request, env, '登入失敗', ctx);
      }
      return jsonError('密碼錯誤或未授權', 401);
    }
    try {
      const body = (await request.json()) as {
        index?: number;
        origName?: string;
        name?: string;
        url?: string;
        include?: string;
        exclude?: string;
        rename?: string;
        token?: string;
      };
      if ((body.index === undefined && !body.origName) || !body.name || !body.url) {
        return jsonError('缺少配置識別資訊、名稱或節點內容', 400);
      }
      const newName = body.name.trim();
      if (isReservedPath(newName)) {
        return jsonError('該配置名稱為系統保留字或包含不合法字元 (/, ?, #)', 400);
      }

      const cleanToken = (body.token || '').trim();
      const favs = await getFavs(env);

      let targetIdx =
        typeof body.origName === 'string' && body.origName.trim() !== ''
          ? favs.findIndex(f => f.name && f.name.trim() === body.origName!.trim())
          : -1;
      if (targetIdx === -1 && body.index !== undefined) {
        targetIdx = body.index;
      }

      if (targetIdx < 0 || targetIdx >= favs.length) {
        return jsonError('欲修改的配置不存在，請重新整理頁面', 400);
      }

      const duplicateIdx = favs.findIndex(
        (f, idx) => idx !== targetIdx && f.name && f.name.trim().toLowerCase() === newName.toLowerCase()
      );
      if (duplicateIdx !== -1) {
        return jsonError('已存在相同名稱的其他配置', 400);
      }

      const oldName = favs[targetIdx]?.name?.trim();

      favs[targetIdx] = {
        name: newName,
        url: body.url,
        include: body.include || '',
        exclude: body.exclude || '',
        rename: body.rename || '',
        token: cleanToken
      };
      await saveFavs(env, favs);

      if (oldName && oldName !== newName) {
        await env.SUB_CACHE.delete(oldName);
        if (oldName !== oldName.toLowerCase()) {
          await env.SUB_CACHE.delete(oldName.toLowerCase());
        }
      }

      const syncData = JSON.stringify({
        content: body.url,
        include: body.include || '',
        exclude: body.exclude || '',
        rename: body.rename || '',
        token: cleanToken
      });
      await env.SUB_CACHE.put(newName, syncData);
      if (newName !== newName.toLowerCase()) {
        await env.SUB_CACHE.put(newName.toLowerCase(), syncData);
      }

      await appendOperationLog(request, env, '修改配置', ctx);

      return new Response('OK', { status: 200, headers: { 'Access-Control-Allow-Origin': '*' } });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return jsonError(`修改配置寫入 KV 失敗: ${msg}`, 500);
    }
  }

  if (request.method === 'DELETE') {
    if (!checkAuth(request, env)) {
      if ((request.headers.get('X-Password') || '').trim() !== '') {
        await appendOperationLog(request, env, '登入失敗', ctx);
      }
      return jsonError('密碼錯誤或未授權', 401);
    }
    try {
      const body = (await request.json()) as { index?: number; origName?: string };
      if (body.index === undefined && !body.origName) return jsonError('缺少識別參數', 400);
      const favs = await getFavs(env);

      let targetIdx =
        typeof body.origName === 'string' && body.origName.trim() !== ''
          ? favs.findIndex(f => f.name && f.name.trim() === body.origName!.trim())
          : -1;
      if (targetIdx === -1 && body.index !== undefined) {
        targetIdx = body.index;
      }

      if (targetIdx >= 0 && targetIdx < favs.length) {
        const removed = favs.splice(targetIdx, 1)[0];
        await saveFavs(env, favs);
        if (removed && removed.name) {
          const rName = removed.name.trim();
          await env.SUB_CACHE.delete(rName);
          if (rName !== rName.toLowerCase()) {
            await env.SUB_CACHE.delete(rName.toLowerCase());
          }
        }
        await appendOperationLog(request, env, '刪除配置', ctx);
      }
      return new Response('OK', { status: 200, headers: { 'Access-Control-Allow-Origin': '*' } });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return jsonError(`刪除配置失敗: ${msg}`, 500);
    }
  }

  return null;
}

````

## File: src/routes/sub.ts
````ts
// src/routes/sub.ts
import { Env } from '../types';
import { HTML_PAGE } from '../ui';
import {
  toSingBoxWithTemplate,
  toClashWithTemplate,
  toBase64,
  toSurge,
  toQuantumultX,
  toLoon,
  toHonk
} from '../generators';
import { loadNodesWithTraffic, filterAndRenameNodes } from '../services/node-loader';
import { scheduleLog } from '../services/audit';
import { timingSafeEqualStr } from '../utils';

function buildExactBase64SubUrl(url: URL, storedToken: string): string {
  const u = new URL(url.toString());
  const isLocal = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if (!isLocal) {
    u.protocol = 'https:';
  }
  u.searchParams.delete('force');
  u.searchParams.delete('nocache');
  if (storedToken && !u.searchParams.has('token')) {
    u.searchParams.set('token', storedToken);
  }
  u.searchParams.set('target', 'base64');
  return u.toString();
}

export async function handleSubRoute(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  url: URL,
  version: string
): Promise<Response> {
  let urlParam = url.searchParams.get('url') || '';
  let includeParam = url.searchParams.get('include') || '';
  let excludeParam = url.searchParams.get('exclude') || '';
  let renameParam = url.searchParams.get('rename') || '';
  const nameParam = url.searchParams.get('name') || '';
  const forceRefresh = url.searchParams.has('force') || url.searchParams.has('nocache');

  const rawPath = url.pathname.replace(/^\/+/, '');
  const path = decodeURIComponent(rawPath).trim();
  let detectedProfileName = nameParam;
  let storedToken = '';
  let foundInKv = false;

  if (path && path !== 'sub' && path !== 'favicon.ico' && path !== '') {
    if (!detectedProfileName) {
      detectedProfileName = path;
    }

    const candidateKeys = Array.from(new Set([path, path.toLowerCase(), path.toUpperCase()]));
    const kvResults = await Promise.all(candidateKeys.map(k => env.SUB_CACHE.get(k)));
    const stored = kvResults.find(v => Boolean(v)) || null;

    if (stored) {
      foundInKv = true;
      try {
        const parsed = JSON.parse(stored) as {
          content?: string;
          include?: string;
          exclude?: string;
          rename?: string;
          token?: string;
        };
        if (parsed && parsed.content) {
          urlParam = parsed.content;
          if (!includeParam) includeParam = parsed.include || '';
          if (!excludeParam) excludeParam = parsed.exclude || '';
          if (!renameParam) renameParam = parsed.rename || '';
          storedToken = (parsed.token || '').trim();
        }
      } catch {
        urlParam = stored;
      }
    }

    if (!urlParam || urlParam.trim() === '') {
      try {
        const favsData = await env.SUB_CACHE.get('favorites');
        if (favsData) {
          const favsList = JSON.parse(favsData) as Array<Record<string, string>>;
          const matched = favsList.find(f => f.name && f.name.trim().toLowerCase() === path.toLowerCase());
          if (matched && matched.url) {
            foundInKv = true;
            urlParam = matched.url;
            if (!includeParam) includeParam = matched.include || '';
            if (!excludeParam) excludeParam = matched.exclude || '';
            if (!renameParam) renameParam = matched.rename || '';
            storedToken = (matched.token || '').trim();
            detectedProfileName = matched.name;
          }
        }
      } catch {}
    }

    // 防掃描校驗：若配置設有 Token，無 Token 或錯誤 Token 統一回傳 404 Not Found（防列舉），並記為異常存取
    if (foundInKv && storedToken) {
      const providedToken = (url.searchParams.get('token') || '').trim();
      if (!providedToken || !timingSafeEqualStr(providedToken, storedToken)) {
        scheduleLog(request, env, ctx, '異常存取');
        return new Response('Not Found', {
          status: 404,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    }
  }

  if (!urlParam || urlParam.trim() === '') {
    if (path === 'sub') {
      return new Response('Error: Missing parameter "url"', { status: 400 });
    }
    if (path === 'favicon.ico') {
      return new Response(null, { status: 204 });
    }
    if (path !== '') {
      return new Response('Not Found', {
        status: 404,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
    const dynamicHtml = HTML_PAGE.replace('id="appVersionBadge">PRO</span>', `id="appVersionBadge">v${version}</span>`);
    return new Response(dynamicHtml, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }

  let target = url.searchParams.get('target');

  if (!target) {
    const ua = (request.headers.get('User-Agent') || '').toLowerCase();
    if (ua.includes('clash') || ua.includes('mihomo') || ua.includes('stash') || ua.includes('surfboard')) {
      target = 'clash';
    } else if (ua.includes('sing-box') || ua.includes('singbox') || ua.includes('hiddify')) {
      target = 'singbox';
    } else if (ua.includes('surge')) {
      target = 'surge';
    } else if (ua.includes('quantumult')) {
      target = 'quanx';
    } else if (ua.includes('loon')) {
      target = 'loon';
    } else if (ua.includes('honk') || ua.includes('dae')) {
      target = 'honk';
    } else if (ua.includes('v2ray') || ua.includes('shadowrocket')) {
      target = 'base64';
    }
  }

  const finalProfileName = detectedProfileName || 'subscription';

  // Honk / DAE 快速通道：僅需產出引用 Base64 訂閱的 config.dae，無需浪費時間重複抓取與解析所有上游節點
  if (target === 'honk' || target === 'dae') {
    try {
      const base64SubUrl = buildExactBase64SubUrl(url, storedToken);
      const result = await toHonk([], base64SubUrl, finalProfileName, forceRefresh);
      scheduleLog(request, env, ctx, '獲取訂閱');

      const filenameAscii = `${finalProfileName.replace(/[^a-zA-Z0-9_-]/g, '_')}.dae`;
      const filenameUtf8 = encodeURIComponent(`${finalProfileName}.dae`);

      return new Response(result, {
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers':
            'Content-Disposition, Profile-Title, Subscription-Title, Profile-Update-Interval, subscription-userinfo',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
          'Content-Disposition': `inline; filename="${filenameAscii}"; filename*=UTF-8''${filenameUtf8}`,
          'Profile-Title': finalProfileName,
          'Subscription-Title': finalProfileName,
          'profile-update-interval': '3600'
        }
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return new Response(`轉換配置失敗: ${msg}`, {
        status: 500,
        headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }

  const { nodes: allNodes, errors, traffic } = await loadNodesWithTraffic(urlParam);

  if (allNodes.length === 0) {
    const errorMsg = errors.length > 0 ? errors.join('\n') : '未解析到任何有效節點。';
    return new Response(errorMsg, { status: 400 });
  }

  const uniqueNodes = filterAndRenameNodes(allNodes, includeParam, excludeParam, renameParam);

  if (uniqueNodes.length === 0) {
    return new Response('所有節點均已被過濾條件排除，無可用節點。', { status: 400 });
  }

  if (!target) {
    scheduleLog(request, env, ctx, '獲取訂閱');

    const host = `https://${url.host}`;
    let basePreview = `${host}/?url=${encodeURIComponent(urlParam)}`;
    if (path && path !== 'sub' && path !== 'favicon.ico' && path !== '') {
      basePreview = `${host}/${encodeURIComponent(path)}`;
      if (storedToken) basePreview += `?token=${encodeURIComponent(storedToken)}`;
    }
    const sep = basePreview.includes('?') ? '&' : '?';

    let filterQuery = '';
    if (includeParam && !foundInKv) filterQuery += `&include=${encodeURIComponent(includeParam)}`;
    if (excludeParam && !foundInKv) filterQuery += `&exclude=${encodeURIComponent(excludeParam)}`;
    if (renameParam && !foundInKv) filterQuery += `&rename=${encodeURIComponent(renameParam)}`;
    if (detectedProfileName && !foundInKv) filterQuery += `&name=${encodeURIComponent(detectedProfileName)}`;

    const htmlInfo = `<!DOCTYPE html><html lang="zh-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>轉換完成</title><style>
* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: radial-gradient(ellipse at 50% 0%, #0d1633 0%, #040711 75%); color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, sans-serif; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; position: relative; overflow-x: hidden; }
body::before, body::after { content: ""; position: fixed; border-radius: 50%; filter: blur(90px); pointer-events: none; z-index: -1; }
body::before { width: 420px; height: 420px; top: -100px; left: -80px; background: rgba(59, 130, 246, 0.34); }
body::after { width: 440px; height: 440px; bottom: -120px; right: -80px; background: rgba(6, 182, 212, 0.25); }
.glass-panel { background: linear-gradient(145deg, rgba(255,255,255,0.085) 0%, rgba(255,255,255,0.025) 100%); backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%); border: 1px solid rgba(255,255,255,0.16); border-radius: 24px; padding: 36px 28px; max-width: 680px; width: 100%; text-align: center; box-shadow: 0 24px 56px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.22); }
h1 { font-size: 1.5rem; margin-bottom: 22px; font-weight: 700; }
.links { display: flex; flex-wrap: wrap; gap: 12px; justify-content: center; }
a { display: inline-flex; align-items: center; justify-content: center; padding: 12px 20px; background: linear-gradient(135deg, rgba(59,130,246,0.88), rgba(37,99,235,0.85)); color: #fff; text-decoration: none; border-radius: 14px; font-weight: 600; font-size: 0.92rem; border: 1px solid rgba(255,255,255,0.24); box-shadow: 0 8px 20px rgba(37,99,235,0.35), inset 0 1px 0 rgba(255,255,255,0.32); transition: transform 0.2s, box-shadow 0.2s; }
a:hover { transform: translateY(-2px); box-shadow: 0 12px 28px rgba(59,130,246,0.48), inset 0 1px 0 rgba(255,255,255,0.4); }
@media (prefers-reduced-motion: reduce) { a { transition: none; } }
</style></head>
<body>
  <div class="glass-panel">
    <h1>⚡ 成功轉換 ${uniqueNodes.length} 個節點</h1>
    <div class="links">
      <a href="${basePreview}${sep}target=clash${filterQuery}">Clash Meta (YAML)</a>
      <a href="${basePreview}${sep}target=singbox${filterQuery}">Sing-Box (JSON)</a>
      <a href="${basePreview}${sep}target=surge${filterQuery}">Surge 5</a>
      <a href="${basePreview}${sep}target=quanx${filterQuery}">Quantumult X</a>
      <a href="${basePreview}${sep}target=loon${filterQuery}">Loon</a>
      <a href="${basePreview}${sep}target=base64${filterQuery}">Base64</a>
      <a href="${basePreview}${sep}target=honk${filterQuery}">Honk / dae (config.dae)</a>
    </div>
  </div>
</body></html>`;
    return new Response(htmlInfo, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }

  let result = '';
  let contentType = 'text/plain';
  let fileExt = '.txt';

  try {
    if (target === 'clash') {
      result = await toClashWithTemplate(uniqueNodes, env, forceRefresh);
      contentType = 'text/yaml';
      fileExt = '.yaml';
    } else if (target === 'surge') {
      result = toSurge(uniqueNodes);
      contentType = 'text/plain';
      fileExt = '.conf';
    } else if (target === 'quanx' || target === 'qx') {
      result = toQuantumultX(uniqueNodes);
      contentType = 'text/plain';
      fileExt = '.txt';
    } else if (target === 'loon') {
      result = toLoon(uniqueNodes);
      contentType = 'text/plain';
      fileExt = '.conf';
    } else if (target === 'base64') {
      result = toBase64(uniqueNodes);
      contentType = 'text/plain';
      fileExt = '.txt';
    } else {
      result = await toSingBoxWithTemplate(uniqueNodes, env, forceRefresh);
      contentType = 'application/json';
      fileExt = '.json';
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return new Response(`轉換配置失敗: ${msg}`, {
      status: 500,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' }
    });
  }

  scheduleLog(request, env, ctx, '獲取訂閱');

  const filenameAscii = `${finalProfileName.replace(/[^a-zA-Z0-9_-]/g, '_')}${fileExt}`;
  const filenameUtf8 = encodeURIComponent(`${finalProfileName}${fileExt}`);

  const responseHeaders: Record<string, string> = {
    'Content-Type': `${contentType}; charset=utf-8`,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers':
      'Content-Disposition, Profile-Title, Subscription-Title, Profile-Update-Interval, subscription-userinfo',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'Content-Disposition': `inline; filename="${filenameAscii}"; filename*=UTF-8''${filenameUtf8}`,
    'Profile-Title': finalProfileName,
    'Subscription-Title': finalProfileName,
    'profile-update-interval': '3600'
  };

  if (traffic.hasTrafficInfo) {
    let userInfoHeader = `upload=${traffic.totalUpload}; download=${traffic.totalDownload}; total=${traffic.totalTotal}`;
    if (traffic.minExpire > 0) userInfoHeader += `; expire=${traffic.minExpire}`;
    responseHeaders['subscription-userinfo'] = userInfoHeader;
  }

  return new Response(result, { headers: responseHeaders });
}

````

## File: src/utils.ts
````ts
// src/utils.ts
import { ProxyNode } from './types';

// --- Constant-Time 字串比對（防時序側信道） ---
export function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  const maxLen = Math.max(bufA.length, bufB.length);
  let diff = bufA.length ^ bufB.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (bufA[i] ?? 0) ^ (bufB[i] ?? 0);
  }
  return diff === 0;
}

// --- 安全 Base64 解碼 ---
export function safeBase64Decode(str: string): string {
  try {
    let b64 = str.replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/=]/g, '');
    while (b64.length % 4) b64 += '=';

    const binaryStr = atob(b64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

export function utf8ToBase64(str: string): string {
  try {
    return btoa(
      encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) => {
        return String.fromCharCode(parseInt(p1, 16));
      })
    );
  } catch {
    return btoa(str);
  }
}

export function tryDecodeURIComponent(str: string): string {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

// --- 自動加入國旗 Emoji 的智慧辨識系統（覆蓋全球主要代理地區與 Cloudflare 機房 IATA 代碼） ---
export function addFlag(name: string): string {
  if (/[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]/.test(name)) {
    return name;
  }

  const upper = name.toUpperCase();

  const isMatch = (codes: string, keywords: string): boolean => {
    const codeRegex = new RegExp(`(?:^|[^A-Z])(${codes})(?![A-Z])`);
    const keywordRegex = new RegExp(`(${keywords})`);
    return codeRegex.test(upper) || keywordRegex.test(upper);
  };

  if (isMatch('HK|HKG', '香港|深港|HONGKONG|HONG KONG')) return '🇭🇰 ' + name;
  if (isMatch('TW|TWN|TPE|KHH|RMQ', '台灣|臺灣|台湾|台北|臺北|新北|桃園|桃园|台中|臺中|台南|臺南|高雄|彰化|TAIWAN|TAIPEI|KAOHSIUNG')) return '🇹🇼 ' + name;
  if (isMatch('JP|JPN|TYO|OSA|NRT|HND|KIX|FUK|OKA|CTS|NGO', '日本|东京|東京|大阪|埼玉|福岡|福冈|沖繩|冲绳|沖縄|札幌|名古屋|橫濱|横浜|慢日|川日|JAPAN|TOKYO|OSAKA|FUKUOKA')) return '🇯🇵 ' + name;
  if (isMatch('SG|SGP|SIN', '新加坡|狮城|獅城|SINGAPORE')) return '🇸🇬 ' + name;
  if (
    isMatch(
      'US|USA|LAX|SFO|SJC|SEA|NYC|JFK|EWR|LGA|ORD|MDW|DFW|DAL|IAD|DCA|BWI|ATL|MIA|DEN|IAH|HOU|BOS|PHX|LAS|MSP|DTW|CLT|PHL|HNL|SAN|PDX|SLC|MCI|STL|MCO|TPA|AUS|RDU|BNA|PIT|CLE|IND|CMH|MKE|JAX|BUF|RIC|OMA|OKC|TUL|SAT|MEM|SDF|SNA|SMF|OAK|BUR|ONT',
      '美国|美國|美利堅|洛杉矶|洛杉磯|圣何塞|聖何塞|圣荷西|聖荷西|硅谷|矽谷|波特兰|波特蘭|西雅图|西雅圖|芝加哥|达拉斯|達拉斯|纽约|紐約|华盛顿|華盛頓|阿什本|亚特兰大|亞特蘭大|迈阿密|邁阿密|休斯顿|休士頓|丹佛|凤凰城|鳳凰城|拉斯维加斯|拉斯維加斯|夏威夷|檀香山|波士顿|波士頓|费城|費城|底特律|明尼阿波利斯|夏洛特|圣路易斯|聖路易斯|奥兰多|奧蘭多|奥斯汀|奧斯汀|盐湖城|鹽湖城|AMERICA|UNITED STATES|CHICAGO|DALLAS|ASHBURN|ATLANTA|MIAMI|DENVER|HOUSTON|BOSTON|PHOENIX|SEATTLE|SAN JOSE|LOS ANGELES|SAN FRANCISCO|PORTLAND|NEW YORK|HONOLULU'
    )
  ) {
    return '🇺🇸 ' + name;
  }
  if (isMatch('KR|KOR|ICN|SEL|PUS|GMP', '韩国|韓國|首尔|首爾|釜山|仁川|春川|KOREA|SEOUL|BUSAN')) return '🇰🇷 ' + name;
  if (isMatch('UK|GB|GBR|LHR|LON|MAN|EDI|BHX', '英国|英國|伦敦|倫敦|曼彻斯特|曼徹斯特|爱丁堡|愛丁堡|伯明翰|BRITAIN|ENGLAND|UNITED KINGDOM|LONDON|MANCHESTER')) return '🇬🇧 ' + name;
  if (isMatch('NL|NLD|AMS|RTM|EIN', '荷兰|荷蘭|阿姆斯特丹|鹿特丹|NETHERLANDS|AMSTERDAM')) return '🇳🇱 ' + name;
  if (isMatch('BR|BRA|SAO|GRU|GIG|BSB|POA|FOR', '巴西|圣保罗|聖保羅|里约|里約|巴西利亚|巴西利亞|BRAZIL|SAO PAULO')) return '🇧🇷 ' + name;
  if (isMatch('EG|EGY|CAI|HBE', '埃及|开罗|開羅|亚历山大|亞歷山大|EGYPT|CAIRO')) return '🇪🇬 ' + name;
  if (isMatch('VN|VNM|HAN|SGN|DAD', '越南|河内|河內|西贡|西貢|胡志明|岘港|峴港|VIETNAM|HANOI|HO CHI MINH')) return '🇻🇳 ' + name;
  if (isMatch('MO|MAC|MFM', '澳門|澳门|MACAU|MACAO')) return '🇲🇴 ' + name;
  if (isMatch('KH|KHM|PNH|REP', '柬埔寨|金边|金邊|暹粒|CAMBODIA|PHNOM PENH')) return '🇰🇭 ' + name;
  if (isMatch('GR|GRC|ATH|SKG', '希腊|希臘|雅典|塞萨洛尼基|GREECE|ATHENS')) return '🇬🇷 ' + name;
  if (isMatch('PL|POL|WAW|KRK|WRO|GDN', '波兰|波蘭|华沙|華沙|克拉科夫|POLAND|WARSAW')) return '🇵🇱 ' + name;
  if (isMatch('IT|ITA|MIL|MXP|LIN|FCO|ROM|PMO|VCE', '意大利|義大利|米兰|米蘭|罗马|羅馬|巴勒莫|威尼斯|ITALY|MILAN|ROME')) return '🇮🇹 ' + name;
  if (isMatch('ES|ESP|MAD|BCN|VLC', '西班牙|马德里|馬德里|巴塞罗那|巴塞隆納|瓦伦西亚|SPAIN|MADRID|BARCELONA')) return '🇪🇸 ' + name;
  // 先匹配法國明確標識（避免 "France FRA" 被 FRA 當成法蘭克福）
  if (isMatch('FR|CDG|PAR|MRS|LYS', '法国|法國|巴黎|马赛|馬賽|里昂|FRANCE|PARIS|MARSEILLE|LYON')) return '🇫🇷 ' + name;
  if (isMatch('DE|DEU|FRA|MUC|BER|TXL|DUS|CGN|STR', '德国|德國|法兰克福|法蘭克福|慕尼黑|柏林|杜塞尔多夫|杜塞爾多夫|汉堡|漢堡|GERMANY|FRANKFURT|MUNICH|BERLIN|HAMBURG')) return '🇩🇪 ' + name;
  if (isMatch('RU|RUS|SVO|DME|VKO|OVB|VVO|KHV', '俄罗斯|俄羅斯|莫斯科|圣彼得堡|聖彼得堡|新西伯利亚|伯力|海参崴|RUSSIA|MOSCOW')) return '🇷🇺 ' + name;
  if (isMatch('CH|CHE|ZRH|GVA', '瑞士|苏黎世|蘇黎世|日内瓦|日內瓦|SWITZERLAND|ZURICH|GENEVA')) return '🇨🇭 ' + name;
  if (isMatch('SE|SWE|ARN', '瑞典|斯德哥尔摩|斯德哥爾摩|哥德堡|SWEDEN|STOCKHOLM')) return '🇸🇪 ' + name;
  if (isMatch('NO(?!\\.)|NOR|OSL', '挪威|奥斯陆|奧斯陸|NORWAY|OSLO')) return '🇳🇴 ' + name;
  if (isMatch('FI|FIN|HEL', '芬兰|芬蘭|赫尔辛基|赫爾辛基|FINLAND|HELSINKI')) return '🇫🇮 ' + name;
  if (isMatch('DK|DNK|CPH', '丹麦|丹麥|哥本哈根|DENMARK|COPENHAGEN')) return '🇩🇰 ' + name;
  if (isMatch('IE|IRL|DUB|ORK', '爱尔兰|愛爾蘭|都柏林|DUBLIN|IRELAND')) return '🇮🇪 ' + name;
  if (isMatch('PT|PRT|LIS|OPO', '葡萄牙|里斯本|波尔图|波圖|PORTUGAL|LISBON')) return '🇵🇹 ' + name;
  if (isMatch('TH|THA|BKK|DMK|CNX|HKT', '泰国|泰國|曼谷|清迈|清邁|普吉|THAILAND|BANGKOK')) return '🇹🇭 ' + name;
  if (isMatch('MY|MYS|KUL|JHB|PEN|BKI', '马来西亚|馬來西亞|吉隆坡|新山|槟城|檳城|MALAYSIA|KUALA LUMPUR')) return '🇲🇾 ' + name;
  if (isMatch('PH|PHL|MNL|CEB', '菲律宾|菲律賓|马尼拉|馬尼拉|宿务|宿霧|PHILIPPINES|MANILA')) return '🇵🇭 ' + name;
  if (isMatch('ID|IDN|CGK|DPS', '印度尼西亚|印度尼西亞|印尼|雅加达|雅加達|巴厘岛|峇里島|泗水|INDONESIA|JAKARTA')) return '🇮🇩 ' + name;
  if (isMatch('TR|TUR|IST|SAW|ESB|ADB', '土耳其|伊斯坦堡|伊斯坦布尔|伊斯坦布爾|安卡拉|TURKEY|ISTANBUL|ANKARA')) return '🇹🇷 ' + name;
  if (isMatch('IN|IND|BOM|DEL|BLR|MAA|HYD|CCU', '印度|孟买|孟買|新德里|德里|班加罗尔|邦加羅爾|清奈|海得拉巴|加尔各答|INDIA|MUMBAI|NEW DELHI|BANGALORE')) return '🇮🇳 ' + name;
  if (isMatch('CA|CAN|YVR|YYZ|YUL|YYC|YOW|YHZ|YWG|YEG', '加拿大|多伦多|多倫多|温哥华|溫哥華|蒙特利尔|蒙特婁|卡尔加里|卡加利|渥太华|渥太華|CANADA|TORONTO|VANCOUVER|MONTREAL|CALGARY')) return '🇨🇦 ' + name;
  if (isMatch('AU|AUS|SYD|MEL|BNE|PER|ADL|CBR', '澳大利亚|澳大利亞|澳洲|悉尼|雪梨|墨尔本|墨爾本|墨本|布里斯班|布里斯本|珀斯|伯斯|阿德莱德|阿德萊德|堪培拉|坎培拉|AUSTRALIA|SYDNEY|MELBOURNE|BRISBANE|PERTH')) return '🇦🇺 ' + name;
  if (isMatch('CN|CHN|SHA|PVG|PEK|PKX|SZX|CTU|HGH|NKG|WUH|CKG|XIY|XMN|CSX|TAO|DLC|TSN', '中国|中國|回国|回國|国内|國內|北京|上海|广州|廣州|深圳|杭州|成都|武汉|武漢|南京|重庆|重慶|CHINA')) return '🇨🇳 ' + name;
  if (isMatch('NZ|NZL|AKL|CHC|WLG', '新西兰|新西蘭|纽西兰|紐西蘭|奥克兰|奧克蘭|基督城|惠灵顿|惠靈頓|NEW ZEALAND|AUCKLAND')) return '🇳🇿 ' + name;
  if (isMatch('AE|ARE|DXB|AUH|SHJ', '阿联酋|阿聯酋|迪拜|杜拜|阿布扎比|阿布達比|UAE|DUBAI')) return '🇦🇪 ' + name;
  if (isMatch('SA|SAU|RUH|JED|DMM', '沙特|沙烏地阿拉伯|沙地|利雅得|利雅德|吉达|吉達|SAUDI|RIYADH')) return '🇸🇦 ' + name;
  if (isMatch('IL|ISR|TLV|HFA', '以色列|特拉维夫|特拉維夫|耶路撒冷|ISRAEL|TEL AVIV')) return '🇮🇱 ' + name;
  if (isMatch('KZ|KAZ|ALA|NQZ|TSE', '哈萨克斯坦|哈薩克|阿拉木图|阿拉木圖|阿斯塔纳|阿斯塔納|KAZAKHSTAN|ALMATY')) return '🇰🇿 ' + name;
  if (isMatch('PK|PAK|KHI|ISB|LHE', '巴基斯坦|卡拉奇|喀拉蚩|伊斯兰堡|伊斯蘭堡|拉合尔|拉合爾|PAKISTAN|KARACHI|ISLAMABAD')) return '🇵🇰 ' + name;
  if (isMatch('ZA|ZAF|CPT|JNB|DUR', '南非|开普敦|開普敦|约翰内斯堡|約翰尼斯堡|SOUTH AFRICA|CAPE TOWN|JOHANNESBURG')) return '🇿🇦 ' + name;

  // 歐洲、美洲、中東與亞太其餘常見代理地區
  if (isMatch('AUT|VIE', '奥地利|奧地利|维也纳|維也納|AUSTRIA|VIENNA')) return '🇦🇹 ' + name;
  if (isMatch('BE|BEL|BRU', '比利时|比利時|布鲁塞尔|布魯塞爾|BELGIUM|BRUSSELS')) return '🇧🇪 ' + name;
  if (isMatch('CZ|CZE|PRG', '捷克|布拉格|CZECH|PRAGUE')) return '🇨🇿 ' + name;
  if (isMatch('HU|HUN|BUD', '匈牙利|布达佩斯|布達佩斯|HUNGARY|BUDAPEST')) return '🇭🇺 ' + name;
  if (isMatch('RO|ROU|OTP', '罗马尼亚|羅馬尼亞|布加勒斯特|ROMANIA|BUCHAREST')) return '🇷🇴 ' + name;
  if (isMatch('BG|BGR|SOF', '保加利亚|保加利亞|索非亚|索菲亞|BULGARIA|SOFIA')) return '🇧🇬 ' + name;
  if (isMatch('UA|UKR|KBP|IEV', '乌克兰|烏克蘭|基辅|基輔|UKRAINE|KYIV|KIEV')) return '🇺🇦 ' + name;
  if (isMatch('MX|MEX|QRO|GDL|MTY', '墨西哥|墨西哥城|克雷塔罗|克雷塔羅|MEXICO')) return '🇲🇽 ' + name;
  if (isMatch('ARG|EZE|AEP', '阿根廷|布宜诺斯艾利斯|布宜諾斯艾利斯|ARGENTINA')) return '🇦🇷 ' + name;
  if (isMatch('CL|CHL|SCL', '智利|圣地亚哥|聖地牙哥|CHILE|SANTIAGO')) return '🇨🇱 ' + name;
  if (isMatch('COL|BOG|MDE', '哥伦比亚|哥倫比亞|波哥大|麦德林|COLOMBIA|BOGOTA')) return '🇨🇴 ' + name;
  if (isMatch('LIM', '秘鲁|秘魯|利马|利馬|PERU|LIMA')) return '🇵🇪 ' + name;
  if (isMatch('NG|NGA|ABV', '尼日利亚|奈及利亞|拉各斯|NIGERIA|LAGOS')) return '🇳🇬 ' + name;
  if (isMatch('KE|KEN|NBO', '肯尼亚|肯亞|内罗毕|奈洛比|KENYA|NAIROBI')) return '🇰🇪 ' + name;
  if (isMatch('MA|MAR|CMN|RAK', '摩洛哥|卡萨布兰卡|卡薩布蘭卡|MOROCCO|CASABLANCA')) return '🇲🇦 ' + name;
  if (isMatch('QA|QAT|DOH', '卡塔尔|卡達|多哈|杜哈|QATAR|DOHA')) return '🇶🇦 ' + name;
  if (isMatch('KW|KWT|KWI', '科威特|KUWAIT')) return '🇰🇼 ' + name;
  if (isMatch('OMN|MCT', '阿曼|马斯喀特|馬斯喀特|OMAN|MUSCAT')) return '🇴🇲 ' + name;
  if (isMatch('BH|BHR|BAH', '巴林|BAHRAIN')) return '🇧🇭 ' + name;
  if (isMatch('JO|JOR|AMM', '约旦|約旦|安曼|JORDAN|AMMAN')) return '🇯🇴 ' + name;
  if (isMatch('GEO|TBS', '格鲁吉亚|喬治亞|第比利斯|GEORGIA|TBILISI')) return '🇬🇪 ' + name;
  if (isMatch('ARM|EVN', '亚美尼亚|亞美尼亞|埃里温|葉里溫|ARMENIA|YEREVAN')) return '🇦🇲 ' + name;
  if (isMatch('AZ|AZE|GYD', '阿塞拜疆|亞塞拜然|巴库|巴庫|AZERBAIJAN|BAKU')) return '🇦🇿 ' + name;
  if (isMatch('UZ|UZB|TAS', '乌兹别克|烏茲別克|塔什干|UZBEKISTAN|TASHKENT')) return '🇺🇿 ' + name;
  if (isMatch('MN|MNG|ULN', '蒙古|乌兰巴托|烏蘭巴托|MONGOLIA')) return '🇲🇳 ' + name;
  if (isMatch('MM|MMR|RGN', '缅甸|緬甸|仰光|MYANMAR|YANGON')) return '🇲🇲 ' + name;
  if (isMatch('LAO|VTE', '老挝|寮國|万象|永珍|LAOS')) return '🇱🇦 ' + name;
  if (isMatch('BD|BGD|DAC', '孟加拉|达卡|達卡|BANGLADESH|DHAKA')) return '🇧🇩 ' + name;
  if (isMatch('LK|LKA|CMB', '斯里兰卡|斯里蘭卡|科伦坡|可倫坡|SRI LANKA|COLOMBO')) return '🇱🇰 ' + name;
  if (isMatch('NP|NPL|KTM', '尼泊尔|尼泊爾|加德满都|加德滿都|NEPAL|KATHMANDU')) return '🇳🇵 ' + name;
  if (isMatch('ISL|KEF|REK', '冰岛|冰島|雷克雅未克|ICELAND|REYKJAVIK')) return '🇮🇸 ' + name;
  if (isMatch('LUX', '卢森堡|盧森堡|LUXEMBOURG')) return '🇱🇺 ' + name;
  if (isMatch('SRB|BEG', '塞尔维亚|塞爾維亞|贝尔格莱德|貝爾格萊德|SERBIA|BELGRADE')) return '🇷🇸 ' + name;
  if (isMatch('HR|HRV|ZAG', '克罗地亚|克羅埃西亞|萨格勒布|札格瑞布|CROATIA|ZAGREB')) return '🇭🇷 ' + name;
  if (isMatch('SVN|LJU', '斯洛文尼亚|斯洛維尼亞|卢布尔雅那|SLOVENIA')) return '🇸🇮 ' + name;
  if (isMatch('SK|SVK|BTS', '斯洛伐克|布拉迪斯拉发|布拉提斯拉瓦|SLOVAKIA')) return '🇸🇰 ' + name;
  if (isMatch('LT|LTU|VNO', '立陶宛|维尔纽斯|維爾紐斯|LITHUANIA|VILNIUS')) return '🇱🇹 ' + name;
  if (isMatch('LV|LVA|RIX', '拉脱维亚|拉脫維亞|里加|LATVIA|RIGA')) return '🇱🇻 ' + name;
  if (isMatch('EE|EST|TLL', '爱沙尼亚|愛沙尼亞|塔林|ESTONIA|TALLINN')) return '🇪🇪 ' + name;
  if (isMatch('MDA|KIV', '摩尔多瓦|摩爾多瓦|MOLDOVA')) return '🇲🇩 ' + name;
  if (isMatch('ALB|TIA', '阿尔巴尼亚|阿爾巴尼亞|ALBANIA')) return '🇦🇱 ' + name;
  if (isMatch('MK|MKD|SKP', '北马其顿|北馬其頓|马其顿|馬其頓|MACEDONIA')) return '🇲🇰 ' + name;
  if (isMatch('CY|CYP|LCA|PFO', '塞浦路斯|賽普勒斯|CYPRUS')) return '🇨🇾 ' + name;
  if (isMatch('MT|MLT|MLA', '马耳他|馬爾他|MALTA')) return '🇲🇹 ' + name;

  return '🇺🇳 ' + name;
}

// 按國旗進行歸類排序（🇺🇳 置於頂部）
export function groupNodesByFlag(nodes: ProxyNode[]): ProxyNode[] {
  const groups = new Map<string, ProxyNode[]>();
  const flagOrder: string[] = [];

  for (const node of nodes) {
    const flaggedName = addFlag(node.name || 'node');

    let flag = '🇺🇳';
    const match = flaggedName.match(/^([\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF])/);
    if (match) {
      flag = match[1];
    }

    if (!groups.has(flag)) {
      groups.set(flag, []);
      flagOrder.push(flag);
    }
    groups.get(flag)!.push(node);
  }

  const standardOrder = [
    '🇭🇰', '🇹🇼', '🇯🇵', '🇸🇬', '🇰🇷',
    '🇺🇸', '🇬🇧', '🇨🇦', '🇦🇺',
    '🇲🇴', '🇨🇳', '🇹🇭', '🇻🇳', '🇲🇾', '🇵🇭', '🇮🇩',
    '🇩🇪', '🇫🇷', '🇳🇱', '🇷🇺', '🇮🇳', '🇹🇷'
  ];

  flagOrder.sort((a, b) => {
    if (a === '🇺🇳' && b !== '🇺🇳') return -1;
    if (b === '🇺🇳' && a !== '🇺🇳') return 1;

    const idxA = standardOrder.indexOf(a);
    const idxB = standardOrder.indexOf(b);

    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;

    return a.localeCompare(b);
  });

  const result: ProxyNode[] = [];
  for (const flag of flagOrder) {
    result.push(...groups.get(flag)!);
  }
  return result;
}

// 去重複命名與標籤對齊
export function deduplicateNodeNames(nodes: ProxyNode[]): ProxyNode[] {
  const seenKey = new Set<string>();
  const nameCount = new Map<string, number>();

  return nodes.filter(node => {
    const credKey =
      node.type === 'wireguard'
        ? `${node.wireguard?.privateKey || ''}:${node.wireguard?.publicKey || ''}:${node.wireguard?.localAddress.join(',') || ''}`
        : node.type === 'masque'
          ? `${node.masque?.privateKey || ''}:${node.masque?.publicKey || ''}:${node.masque?.localIpv4 || ''}`
          : `${node.uuid || ''}:${node.password || ''}:${node.cipher || ''}`;
    const transportKey = `${node.network || ''}:${node.wsPath || node.xhttpPath || node.grpcServiceName || ''}:${node.sni || ''}:${node.wsHeaders?.Host || ''}`;
    const key = `${node.type}:${node.server}:${node.port}:${credKey}:${transportKey}`;

    if (seenKey.has(key)) return false;
    seenKey.add(key);

    let baseName = node.name || 'node';
    baseName = addFlag(baseName);

    if (!nameCount.has(baseName)) {
      nameCount.set(baseName, 1);
      node.name = baseName;
    } else {
      const count = nameCount.get(baseName)! + 1;
      nameCount.set(baseName, count);
      node.name = `${baseName}_${count}`;
    }

    if (node.singboxObj) {
      node.singboxObj.tag = node.name;
    }
    if (node.clashObj) {
      node.clashObj.name = node.name;
    }

    return true;
  });
}

````

## File: src/ui/index.ts
````ts
// src/ui/index.ts
import { UI_STYLES } from './styles';
import { UI_MARKUP } from './markup';
import { UI_SCRIPT } from './script';

export const HTML_PAGE = `<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SubConverter Pro | 全能訂閱轉換器</title>
  
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
  <script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
  
  <style>
${UI_STYLES}
  </style>
</head>
<body>
${UI_MARKUP}
  <script>
${UI_SCRIPT}
  </script>
</body>
</html>
`;

````

## File: src/ui/styles.ts
````ts
// src/ui/styles.ts
export const UI_STYLES = `
    :root {
      --bg-app: #040711;
      --bg-panel: rgba(255, 255, 255, 0.06);
      --bg-input: rgba(6, 10, 24, 0.68);
      --bg-hover: rgba(255, 255, 255, 0.13);
      --text-main: #f8fafc;
      --text-muted: #94a3b8;
      --border: rgba(255, 255, 255, 0.14);
      --border-specular: rgba(255, 255, 255, 0.24);
      --primary: #3b82f6;
      --primary-hover: #60a5fa;
      --success: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
      --radius-sm: 10px;
      --radius-md: 14px;
      --radius-lg: 22px;
      --shadow: 0 20px 50px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.22), inset 1px 0 0 rgba(255, 255, 255, 0.08);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html { background-color: var(--bg-app); }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', "Segoe UI", Roboto, sans-serif;
      background: radial-gradient(ellipse at 50% 0%, #0d1633 0%, #040711 70%);
      color: var(--text-main);
      line-height: 1.5;
      min-height: 100vh;
      position: relative;
      z-index: 0;
      overflow-x: hidden;
      -webkit-font-smoothing: antialiased;
    }

    /* 背景流動極光光斑 (GPU 合成層渲染，不影響文字點擊與排版) */
    body::before,
    body::after {
      content: "";
      position: fixed;
      border-radius: 50%;
      filter: blur(95px);
      pointer-events: none;
      z-index: -1;
      will-change: transform;
    }
    body::before {
      width: 540px;
      height: 540px;
      top: -150px;
      left: -130px;
      background: radial-gradient(circle, rgba(59, 130, 246, 0.36) 0%, rgba(139, 92, 246, 0.22) 55%, transparent 75%);
      animation: liquidDriftA 18s ease-in-out infinite alternate;
    }
    body::after {
      width: 580px;
      height: 580px;
      bottom: -170px;
      right: -130px;
      background: radial-gradient(circle, rgba(6, 182, 212, 0.28) 0%, rgba(59, 130, 246, 0.2) 55%, transparent 75%);
      animation: liquidDriftB 22s ease-in-out infinite alternate;
    }

    @keyframes liquidDriftA {
      0% { transform: translate3d(0, 0, 0) scale(1); }
      100% { transform: translate3d(90px, 60px, 0) scale(1.12); }
    }
    @keyframes liquidDriftB {
      0% { transform: translate3d(0, 0, 0) scale(1); }
      100% { transform: translate3d(-80px, -70px, 0) scale(1.1); }
    }

    svg { width: 1.25rem; height: 1.25rem; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

    .header {
      background: rgba(10, 15, 32, 0.56);
      backdrop-filter: blur(28px) saturate(190%);
      -webkit-backdrop-filter: blur(28px) saturate(190%);
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.32), inset 0 -1px 0 rgba(255, 255, 255, 0.05);
      padding: 1rem 2rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 50;
    }
    .brand { display: flex; align-items: center; gap: 12px; font-weight: 700; font-size: 1.25rem; letter-spacing: -0.01em; }
    .brand svg { color: #60a5fa; width: 1.75rem; height: 1.75rem; filter: drop-shadow(0 0 10px rgba(96, 165, 250, 0.45)); }
    .badge {
      background: rgba(59, 130, 246, 0.18);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: #93c5fd;
      font-size: 0.75rem;
      padding: 4px 10px;
      border-radius: 9999px;
      font-weight: 600;
      border: 1px solid rgba(96, 165, 250, 0.3);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
    }

    .container { max-width: 860px; margin: 2.5rem auto; padding: 0 1.5rem; display: flex; flex-direction: column; gap: 1.5rem; }

    .panel {
      background: linear-gradient(145deg, rgba(255, 255, 255, 0.085) 0%, rgba(255, 255, 255, 0.025) 100%);
      backdrop-filter: blur(24px) saturate(180%);
      -webkit-backdrop-filter: blur(24px) saturate(180%);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      padding: 1.75rem;
      box-shadow: var(--shadow);
    }
    .panel-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 1.25rem; }
    .panel-title { font-size: 1.1rem; font-weight: 600; display: flex; align-items: center; gap: 8px; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.35); }
    .form-group { margin-bottom: 1.25rem; }
    .form-group:last-child { margin-bottom: 0; }
    label { display: block; font-size: 0.875rem; font-weight: 500; color: #cbd5e1; margin-bottom: 0.5rem; }

    /* 輸入框：高對比深色玻璃保護 */
    textarea, input[type="text"], input[type="password"] {
      width: 100%;
      background-color: var(--bg-input);
      border: 1px solid rgba(255, 255, 255, 0.12);
      color: var(--text-main);
      border-radius: var(--radius-md);
      padding: 0.875rem 1rem;
      font-size: 0.95rem;
      outline: none;
      box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.38);
      transition: border-color 0.2s, background-color 0.2s, box-shadow 0.2s;
    }
    textarea { font-family: 'JetBrains Mono', monospace; font-size: 0.875rem; min-height: 140px; resize: vertical; }
    textarea:focus, input[type="text"]:focus, input[type="password"]:focus {
      border-color: rgba(96, 165, 250, 0.78);
      background-color: rgba(8, 13, 30, 0.85);
      box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.22), inset 0 2px 6px rgba(0, 0, 0, 0.38);
    }
    .hint { font-size: 0.8rem; color: var(--text-muted); margin-top: 0.45rem; display: flex; align-items: flex-start; gap: 6px; }

    /* Liquid Pill / Specular 按鈕 */
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 0.75rem 1.25rem; border-radius: var(--radius-md); font-weight: 600; font-size: 0.95rem;
      border: none; cursor: pointer; user-select: none;
      transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.2s, box-shadow 0.2s, border-color 0.2s;
    }
    .btn:active { transform: scale(0.975); }
    .btn-primary {
      background: linear-gradient(135deg, rgba(59, 130, 246, 0.92), rgba(37, 99, 235, 0.88));
      color: white;
      width: 100%;
      padding: 1rem;
      font-size: 1.05rem;
      border: 1px solid rgba(255, 255, 255, 0.25);
      box-shadow: 0 8px 24px rgba(37, 99, 235, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.35);
    }
    .btn-primary:hover {
      background: linear-gradient(135deg, rgba(96, 165, 250, 0.96), rgba(59, 130, 246, 0.92));
      transform: translateY(-1px);
      box-shadow: 0 12px 30px rgba(59, 130, 246, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.45);
    }
    .btn-icon {
      background: rgba(255, 255, 255, 0.06);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: var(--text-main);
      border: 1px solid rgba(255, 255, 255, 0.14);
      padding: 0.6rem;
      border-radius: var(--radius-sm);
      cursor: pointer;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
      transition: transform 0.2s, background 0.2s, color 0.2s, border-color 0.2s;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .btn-icon:hover {
      background: rgba(255, 255, 255, 0.14);
      color: #93c5fd;
      border-color: rgba(255, 255, 255, 0.28);
      transform: translateY(-1px);
    }
    .btn-ghost {
      background: rgba(255, 255, 255, 0.05);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: #cbd5e1;
      padding: 0.5rem 0.8rem;
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: var(--radius-sm);
      font-size: 0.85rem;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14);
    }
    .btn-ghost:hover {
      background: rgba(255, 255, 255, 0.13);
      color: var(--text-main);
      border-color: rgba(255, 255, 255, 0.26);
      transform: translateY(-1px);
    }
    .btn-danger:hover {
      color: #fca5a5;
      border-color: rgba(239, 68, 68, 0.45);
      background: rgba(239, 68, 68, 0.18);
    }

    .results-wrapper { display: none; }
    .results-wrapper.show { display: block; animation: slideUp 0.35s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
    .result-item {
      display: flex; align-items: center; gap: 1rem;
      background: rgba(9, 14, 32, 0.58);
      border: 1px solid rgba(255, 255, 255, 0.11);
      padding: 1rem;
      border-radius: var(--radius-md);
      margin-bottom: 1rem;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
      transition: border-color 0.2s, background 0.2s;
    }
    .result-item:hover {
      border-color: rgba(255, 255, 255, 0.22);
      background: rgba(14, 21, 46, 0.66);
    }
    .result-icon-box {
      width: 44px; height: 44px; border-radius: var(--radius-sm);
      background: rgba(59, 130, 246, 0.12);
      border: 1px solid rgba(96, 165, 250, 0.25);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18);
      display: flex; align-items: center; justify-content: center; color: #60a5fa; flex-shrink: 0;
    }
    .result-info { flex: 1; min-width: 140px; }
    .result-name { font-weight: 600; font-size: 0.95rem; color: var(--text-main); }
    .result-desc { font-size: 0.8rem; color: var(--text-muted); }
    .result-input-wrapper { flex: 2; position: relative; }
    .result-input-wrapper input {
      width: 100%; padding: 0.6rem 0.8rem;
      background: rgba(4, 7, 18, 0.72);
      font-family: 'JetBrains Mono', monospace; font-size: 0.8rem;
      border: 1px solid rgba(255, 255, 255, 0.1); border-radius: var(--radius-sm); color: #cbd5e1;
    }
    .result-actions { display: flex; gap: 6px; flex-shrink: 0; }

    .fav-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1rem; margin-top: 1rem; }
    .fav-card {
      background: rgba(9, 14, 32, 0.58);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: var(--radius-md);
      padding: 1.25rem;
      cursor: pointer;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.14);
      transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), border-color 0.2s, background 0.2s, box-shadow 0.2s;
    }
    .fav-card:hover {
      border-color: rgba(96, 165, 250, 0.55);
      background: rgba(16, 25, 54, 0.7);
      transform: translateY(-3px);
      box-shadow: 0 16px 32px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.26);
    }
    .fav-title { font-weight: 600; font-size: 0.95rem; margin-bottom: 6px; display: flex; align-items: center; gap: 6px; }
    .fav-url { font-family: 'JetBrains Mono', monospace; font-size: 0.75rem; color: var(--text-muted); margin-bottom: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .fav-actions { display: flex; gap: 8px; margin-top: 1rem; padding-top: 1rem; border-top: 1px solid rgba(255, 255, 255, 0.1); justify-content: flex-end; }
    .empty-state {
      text-align: center; padding: 2.5rem; color: var(--text-muted); font-size: 0.9rem;
      border: 1px dashed rgba(255, 255, 255, 0.16); border-radius: var(--radius-md);
      background: rgba(6, 10, 24, 0.42);
    }

    .lock-card {
      background: linear-gradient(150deg, rgba(59, 130, 246, 0.12) 0%, rgba(10, 16, 36, 0.68) 100%);
      backdrop-filter: blur(20px) saturate(160%);
      -webkit-backdrop-filter: blur(20px) saturate(160%);
      border: 1px solid rgba(96, 165, 250, 0.3);
      border-radius: var(--radius-lg);
      padding: 1.75rem 1.5rem;
      text-align: center;
      display: flex;
      flex-direction: column;
      align-items: center;
      max-width: 340px;
      width: 100%;
      margin: 0.75rem auto;
      box-shadow: 0 16px 36px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.22);
    }
    .lock-icon-badge {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: linear-gradient(135deg, rgba(59, 130, 246, 0.28), rgba(37, 99, 235, 0.08));
      border: 1px solid rgba(96, 165, 250, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 0.75rem;
      color: #93c5fd;
      box-shadow: 0 0 22px rgba(59, 130, 246, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.3);
    }
    .lock-icon-badge svg { width: 22px; height: 22px; }
    .lock-title { font-size: 1.05rem; font-weight: 700; color: var(--text-main); margin-bottom: 0.25rem; }
    .lock-desc { font-size: 0.8rem; color: var(--text-muted); max-width: 280px; line-height: 1.4; margin-bottom: 1.25rem; }
    .lock-form { display: flex; flex-direction: column; gap: 10px; width: 100%; max-width: 280px; }
    .lock-form input {
      width: 100% !important; text-align: center; letter-spacing: 2px; font-size: 0.95rem; padding: 0.7rem 1rem;
      background: rgba(4, 7, 18, 0.78); border: 1px solid rgba(255, 255, 255, 0.14); border-radius: var(--radius-sm);
    }
    .lock-form .btn { width: 100% !important; padding: 0.75rem; font-size: 0.92rem; font-weight: 600; }

    /* 操作日誌樣式：高對比玻璃容器 */
    .logs-table-wrap {
      width: 100%; overflow-x: auto;
      background: rgba(6, 10, 24, 0.74);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: var(--radius-md);
      box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.35);
    }
    .logs-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; text-align: left; }
    .logs-table th {
      color: #cbd5e1; font-weight: 600; padding: 0.75rem 0.875rem;
      border-bottom: 1px solid rgba(255, 255, 255, 0.12);
      background: rgba(15, 23, 42, 0.78); white-space: nowrap;
    }
    .logs-table td {
      padding: 0.75rem 0.875rem; border-bottom: 1px solid rgba(255, 255, 255, 0.06);
      color: var(--text-main); vertical-align: middle;
    }
    .logs-table tr:last-child td { border-bottom: none; }
    .logs-table tr:hover td { background: rgba(255, 255, 255, 0.05); }
    .logs-mono { font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; color: #e2e8f0; }
    .logs-url-cell { max-width: 260px; word-break: break-all; font-family: 'JetBrains Mono', monospace; font-size: 0.76rem; color: #cbd5e1; }
    .logs-ua-cell { max-width: 220px; word-break: break-word; font-size: 0.76rem; color: var(--text-muted); }
    .log-badge {
      display: inline-block; padding: 2px 10px; border-radius: 9999px;
      font-size: 0.75rem; font-weight: 600; white-space: nowrap; color: #ffffff;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.25);
    }
    .log-badge-sub { background: rgba(16, 185, 129, 0.88); }
    .log-badge-login { background: rgba(245, 158, 11, 0.9); }
    .log-badge-fail { background: rgba(239, 68, 68, 0.9); }
    .log-badge-edit { background: rgba(59, 130, 246, 0.9); }

    .logs-footer {
      display: flex; align-items: center; justify-content: space-between;
      gap: 1rem; margin-top: 1.25rem; flex-wrap: wrap;
    }
    .logs-note { font-size: 0.8rem; color: var(--text-muted); }
    .logs-modal-content { max-width: 1080px !important; width: 95% !important; padding: 1.75rem !important; }
    .logs-modal-scroll {
      max-height: 62vh; overflow: auto;
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: var(--radius-md);
      background: rgba(6, 10, 24, 0.76);
    }

    /* TG 消息通知設定樣式 */
    .tg-control-row {
      display: flex; align-items: center; justify-content: space-between;
      gap: 1rem; flex-wrap: wrap;
      background: rgba(9, 14, 32, 0.58);
      border: 1px solid rgba(255, 255, 255, 0.11);
      border-radius: var(--radius-md);
      padding: 1rem 1.25rem;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12);
    }
    .tg-left-group { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .tg-label-text { font-weight: 600; font-size: 0.95rem; color: var(--text-main); }
    .tg-checkbox-label {
      display: inline-flex !important; align-items: center; gap: 6px;
      margin-bottom: 0 !important; cursor: pointer; font-size: 0.9rem;
      color: var(--text-main); user-select: none;
    }
    .tg-checkbox-label input[type="checkbox"] {
      width: 16px; height: 16px; accent-color: var(--primary); cursor: pointer;
    }
    .tg-actions-group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .tg-help-box {
      background: rgba(6, 10, 24, 0.72);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: var(--radius-md); padding: 1.2rem 1.35rem;
      font-size: 0.88rem; color: var(--text-main); line-height: 1.7;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08);
    }
    .tg-help-step { margin-bottom: 1rem; }
    .tg-help-step:last-child { margin-bottom: 0; }
    .tg-help-step-title { font-weight: 600; color: #60a5fa; margin-bottom: 4px; display: flex; align-items: center; gap: 6px; }
    .tg-help-box code {
      background: rgba(59, 130, 246, 0.16);
      border: 1px solid rgba(96, 165, 250, 0.25);
      padding: 1px 6px; border-radius: 6px; font-family: 'JetBrains Mono', monospace;
      font-size: 0.8rem; color: #93c5fd;
    }

    @keyframes shake {
      0%, 100% { transform: translateX(0); }
      20%, 60% { transform: translateX(-6px); }
      40%, 80% { transform: translateX(6px); }
    }
    .shake { animation: shake 0.4s ease-in-out; border-color: var(--danger) !important; }

    /* 彈窗液態玻璃遮罩與浮層 */
    .modal-overlay {
      position: fixed; top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(3, 6, 16, 0.62);
      backdrop-filter: blur(14px) saturate(140%);
      -webkit-backdrop-filter: blur(14px) saturate(140%);
      z-index: 100; display: none; align-items: center; justify-content: center;
    }
    .modal-overlay.show { display: flex; }
    .modal-content {
      background: linear-gradient(155deg, rgba(22, 33, 62, 0.84) 0%, rgba(10, 16, 34, 0.9) 100%);
      backdrop-filter: blur(32px) saturate(190%);
      -webkit-backdrop-filter: blur(32px) saturate(190%);
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 24px;
      width: 92%; max-width: 720px; padding: 2rem; max-height: 92vh; overflow-y: auto;
      box-shadow: 0 28px 64px rgba(0, 0, 0, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.28);
    }
    .modal-footer { display: flex; gap: 12px; margin-top: 2rem; justify-content: flex-end; }

    .toast {
      position: fixed; bottom: 2rem; left: 50%; transform: translateX(-50%);
      background: rgba(12, 18, 38, 0.84);
      backdrop-filter: blur(22px) saturate(180%);
      -webkit-backdrop-filter: blur(22px) saturate(180%);
      color: var(--text-main);
      border: 1px solid rgba(255, 255, 255, 0.2);
      padding: 0.8rem 1.5rem; border-radius: 999px; font-weight: 500; font-size: 0.9rem;
      display: flex; align-items: center; gap: 8px; opacity: 0; transition: opacity 0.3s; z-index: 200; pointer-events: none;
      box-shadow: 0 14px 34px rgba(0, 0, 0, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.22);
    }
    .toast.show { opacity: 1; }
    .toast.success svg { color: var(--success); }
    .toast.error svg { color: var(--danger); }
    .cmd-group { display: flex; gap: 8px; margin-top: 8px; align-items: center; width: 100%; }
    .cmd-group input { flex: 1; }
    .cmd-group .btn { flex-shrink: 0; }

    /* 美化玻璃捲軸 */
    ::-webkit-scrollbar { width: 8px; height: 8px; }
    ::-webkit-scrollbar-track { background: rgba(255, 255, 255, 0.03); border-radius: 999px; }
    ::-webkit-scrollbar-thumb { background: rgba(255, 255, 255, 0.18); border-radius: 999px; }
    ::-webkit-scrollbar-thumb:hover { background: rgba(255, 255, 255, 0.32); }

    @keyframes slideUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }

    @media (max-width: 640px) {
      .result-item { flex-direction: column; align-items: stretch; gap: 8px; padding: 1rem; }
      .result-icon-box { display: none; }
      .result-actions { display: grid; grid-template-columns: 1fr 1fr; width: 100%; }
      .result-actions .btn-icon { height: 38px; display: flex; justify-content: center; align-items: center; }
      .lock-card { padding: 1.5rem 1rem; }
      .logs-footer { flex-direction: column; align-items: stretch; }
      .tg-control-row { flex-direction: column; align-items: stretch; }
      .tg-actions-group { justify-content: flex-end; }
    }

    /* 無障礙動效降級保護 (降低系統動態效果 / 省電模式時自動停用動畫) */
    @media (prefers-reduced-motion: reduce) {
      body::before, body::after { animation: none !important; }
      .results-wrapper.show, .shake { animation: none !important; }
      .btn, .btn-icon, .fav-card, .result-item, textarea, input { transition: none !important; }
    }

    /* 不支援 backdrop-filter 之舊瀏覽器容災保底 */
    @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
      .header, .panel, .modal-content, .toast, .lock-card {
        background: rgba(15, 23, 42, 0.94);
      }
    }
`;

````

## File: src/ui/markup.ts
````ts
// src/ui/markup.ts
export const UI_MARKUP = `
  <header class="header">
    <div class="brand">
      <svg viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>
      SubConverter Pro
    </div>
    <span class="badge" id="appVersionBadge">PRO</span>
  </header>

  <div class="container">
    <main class="panel">
      <div class="panel-header">
        <h2 class="panel-title">
          <svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
          資料來源與規則設定
        </h2>
      </div>
      
      <div class="form-group">
        <label for="urlInput">節點連結或訂閱地址 (支援多筆換行，含 WireGuard/MASQUE/WARP/AnyTLS)</label>
        <textarea id="urlInput" placeholder="vmess://...&#10;vless://...&#10;wireguard://...&#10;masque://...&#10;hysteria2://...&#10;https://example.com/sub"></textarea>
      </div>

      <div class="form-group">
        <label for="includeKeywords">僅保留關鍵字節點 (選填，多個用 | 分隔)</label>
        <input type="text" id="includeKeywords" placeholder="例如: 🇭🇰|台灣|TW|IPLC">
      </div>

      <div class="form-group">
        <label for="excludeKeywords">排除關鍵字節點 (選填，多個用 | 分隔)</label>
        <input type="text" id="excludeKeywords" placeholder="例如: 流量|官網|重置|5x">
      </div>

      <div class="form-group">
        <label for="renameKeywords">節點名稱替換 (選填，多個用 | 分隔)</label>
        <input type="text" id="renameKeywords" placeholder="例如: DEL-[69云]|移动优化-專線|ALL-JP">
      </div>
      
      <div class="form-group">
        <label for="shortCode">自訂路徑短連結 (選填)</label>
        <input type="text" id="shortCode" placeholder="例如: proton_vpn">
      </div>

      <div class="form-group">
        <label for="shortToken">自訂短連結存取 Token (選填，留空則直接使用短連結；設定後原裸短連結失效)</label>
        <div class="cmd-group" style="margin-top: 0;">
          <input type="text" id="shortToken" placeholder="例如: 點擊右側「隨機生成」或自訂高強度字串">
          <button type="button" class="btn btn-ghost" onclick="generateRandomToken('shortToken')">
            <svg viewBox="0 0 24 24" style="width:16px;height:16px"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>
            隨機生成
          </button>
        </div>
      </div>
      
      <button class="btn btn-primary" id="generateBtn" onclick="generate()" style="margin-top: 1.5rem;">
        <svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
        <span>執行全客戶端轉換</span>
      </button>
    </main>

    <section class="results-wrapper" id="results">
      <div class="panel">
        <div class="panel-header">
          <h2 class="panel-title">
            <svg viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
            多平台訂閱連結
          </h2>
        </div>
        
        <!-- 自適應 -->
        <div class="result-item">
          <div class="result-icon-box">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>
          </div>
          <div class="result-info"><div class="result-name">自適應 (Auto)</div><div class="result-desc">自動識別客戶端協議</div></div>
          <div class="result-input-wrapper"><input type="text" id="adaptiveUrl" readonly></div>
          <div class="result-actions">
            <button class="btn-icon" onclick="copyResult('adaptiveUrl')" title="複製連結"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
            <button class="btn-icon" onclick="showQr('adaptiveUrl', 'auto')" title="顯示 QR Code"><svg viewBox="0 0 24 24"><rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path></svg></button>
          </div>
        </div>

        <!-- Sing-Box -->
        <div class="result-item">
          <div class="result-icon-box">
            <svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
          </div>
          <div class="result-info"><div class="result-name">Sing-Box</div><div class="result-desc">JSON 配置 · 雙 DoH 高可用</div></div>
          <div class="result-input-wrapper"><input type="text" id="singboxUrl" readonly></div>
          <div class="result-actions">
            <button class="btn-icon" onclick="copyResult('singboxUrl')" title="複製連結"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
            <button class="btn-icon" onclick="showQr('singboxUrl', 'singbox')" title="顯示 Sing-Box 專屬掃碼條碼"><svg viewBox="0 0 24 24"><rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path></svg></button>
          </div>
        </div>

        <!-- Clash Meta -->
        <div class="result-item">
          <div class="result-icon-box">
            <svg viewBox="0 0 24 24"><path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"></path><line x1="16" y1="8" x2="2" y2="22"></line><line x1="17.5" y1="15" x2="9" y2="6.5"></line></svg>
          </div>
          <div class="result-info"><div class="result-name">Clash Meta (Mihomo)</div><div class="result-desc">YAML 配置 · 並發 DoH 競速</div></div>
          <div class="result-input-wrapper"><input type="text" id="clashUrl" readonly></div>
          <div class="result-actions">
            <button class="btn-icon" onclick="copyResult('clashUrl')" title="複製連結"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
            <button class="btn-icon" onclick="showQr('clashUrl', 'clash')" title="顯示 Clash 專屬掃碼條碼"><svg viewBox="0 0 24 24"><rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path></svg></button>
          </div>
        </div>

        <!-- Surge 5 -->
        <div class="result-item">
          <div class="result-icon-box">
            <svg viewBox="0 0 24 24"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>
          </div>
          <div class="result-info"><div class="result-name">Surge 5</div><div class="result-desc">標準 Surge .conf 格式 · 小火箭首選</div></div>
          <div class="result-input-wrapper"><input type="text" id="surgeUrl" readonly></div>
          <div class="result-actions">
            <button class="btn-icon" onclick="copyResult('surgeUrl')" title="複製連結"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
            <button class="btn-icon" onclick="showQr('surgeUrl', 'surge')" title="顯示 Surge 專屬掃碼條碼"><svg viewBox="0 0 24 24"><rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path></svg></button>
          </div>
        </div>

        <!-- Quantumult X -->
        <div class="result-item">
          <div class="result-icon-box">
            <svg viewBox="0 0 24 24"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>
          </div>
          <div class="result-info"><div class="result-name">Quantumult X</div><div class="result-desc">server_remote 遠端節點列表</div></div>
          <div class="result-input-wrapper"><input type="text" id="quanxUrl" readonly></div>
          <div class="result-actions">
            <button class="btn-icon" onclick="copyResult('quanxUrl')" title="複製連結"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
            <button class="btn-icon" onclick="showQr('quanxUrl', 'quanx')" title="顯示 Quantumult X 專屬掃碼條碼"><svg viewBox="0 0 24 24"><rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path></svg></button>
          </div>
        </div>

        <!-- Loon -->
        <div class="result-item">
          <div class="result-icon-box">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"></polygon></svg>
          </div>
          <div class="result-info"><div class="result-name">Loon</div><div class="result-desc">Loon 代理配置清單</div></div>
          <div class="result-input-wrapper"><input type="text" id="loonUrl" readonly></div>
          <div class="result-actions">
            <button class="btn-icon" onclick="copyResult('loonUrl')" title="複製連結"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
            <button class="btn-icon" onclick="showQr('loonUrl', 'loon')" title="顯示 Loon 專屬掃碼條碼"><svg viewBox="0 0 24 24"><rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path></svg></button>
          </div>
        </div>

        <!-- Base64 -->
        <div class="result-item">
          <div class="result-icon-box">
            <svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>
          </div>
          <div class="result-info"><div class="result-name">Base64 / 通用</div><div class="result-desc">通用明文 / v2rayNG / Shadowrocket</div></div>
          <div class="result-input-wrapper"><input type="text" id="base64Url" readonly></div>
          <div class="result-actions">
            <button class="btn-icon" onclick="copyResult('base64Url')" title="複製連結"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
            <button class="btn-icon" onclick="showQr('base64Url', 'shadowrocket')" title="顯示通用掃碼條碼"><svg viewBox="0 0 24 24"><rect width="5" height="5" x="3" y="3" rx="1"></rect><rect width="5" height="5" x="16" y="3" rx="1"></rect><rect width="5" height="5" x="3" y="16" rx="1"></rect><path d="M21 16h-3a2 2 0 0 0-2 2v3"></path><path d="M21 21v.01"></path><path d="M12 7v3a2 2 0 0 1-2 2H7"></path><path d="M3 12h.01"></path><path d="M12 3h.01"></path><path d="M12 16v.01"></path><path d="M16 12h1"></path><path d="M21 12v.01"></path><path d="M12 21v-1"></path></svg></button>
          </div>
        </div>

        <!-- Honk / DAE (放在最下面) -->
        <div class="result-item">
          <div class="result-icon-box">
            <svg viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>
          </div>
          <div class="result-info"><div class="result-name">Honk / DAE</div><div class="result-desc">OpenWrt eBPF 內核級配置 · Doona UI</div></div>
          <div class="result-input-wrapper"><input type="text" id="honkUrl" readonly></div>
          <div class="result-actions">
            <button class="btn-icon" onclick="copyResult('honkUrl')" title="複製連結"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg></button>
          </div>
        </div>
      </div>
    </section>

    <!-- Argo 隧道 2.0 生成器 -->
    <main class="panel">
      <div class="panel-header">
        <h2 class="panel-title" style="color: var(--primary);">
          <svg viewBox="0 0 24 24"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>
          Argo 隧道 2.0 (支援優選 IP / 多端口部署)
        </h2>
        <button class="btn btn-ghost" onclick="openArgoHelpModal()" title="查看 Argo 隧道 2.0 使用說明" style="padding: 0.45rem 0.7rem; font-weight: 700;">?</button>
      </div>
      
      <div class="form-group">
        <button class="btn btn-ghost" id="parseVlessBtn" onclick="parseVlessNodes()" style="width: 100%; justify-content: center; font-weight: 600;">
          第一步：解析並載入目前輸入的 VLESS / VMess 節點
        </button>
      </div>

      <div id="vlessSelectorWrapper" style="display: none; margin-top: 1.25rem; border: 1px solid var(--border); border-radius: var(--radius-md); padding: 1.25rem; background: var(--bg-input);">
        <label style="margin-bottom: 0.75rem; display: block; font-weight: 600;">選擇要轉換的原始節點 (可多選)：</label>
        <div id="vlessCheckboxList" style="display: flex; flex-direction: column; gap: 8px; max-height: 200px; overflow-y: auto; margin-bottom: 1.25rem;"></div>
        
        <div class="form-group">
          <label>1. VPS 本地監聽連接埠 (預設匹配選中節點)</label>
          <input type="text" id="argoLocalPort" value="8080">
        </div>

        <div class="form-group">
          <label>2. Cloudflare 優選 IP / 優選官方域名 (選填，例如 104.16.80.1)</label>
          <input type="text" id="argoCleanIp" placeholder="若留空則預設直接使用 Argo 分配域名">
        </div>

        <div class="form-group">
          <label>3. Cloudflare Tunnel Token (選填，留空啟用臨時隨機隧道)</label>
          <input type="text" id="argoTunnelToken" placeholder="若使用固定隧道請貼上 Token">
        </div>

        <div class="form-group">
          <label>4. 自訂綁定域名 (固定隧道必填)</label>
          <input type="text" id="argoCustomDomain" placeholder="例如: argo.yourdomain.com">
        </div>

        <button class="btn btn-primary" id="generateArgoBtn" onclick="generateArgo()" style="margin-top: 1rem; background: var(--success);">
          第二步：生成 Argo 一鍵部署指令與節點
        </button>
      </div>
    </main>

    <!-- Argo 結果區 -->
    <section class="results-wrapper" id="argoResults">
      <div class="panel">
        <div class="panel-header"><h2 class="panel-title" style="color: var(--success);">Argo 部署指令與節點列表</h2></div>
        <div class="form-group">
          <label>📋 VPS 一鍵部署命令 (root 權限執行)：</label>
          <div class="cmd-group">
            <input type="text" id="argoCurlCmd" readonly>
            <button class="btn btn-ghost" onclick="copyText('argoCurlCmd')">複製指令</button>
          </div>
        </div>
        <div class="form-group">
          <label>🔗 新生成的 Argo 節點列表：</label>
          <textarea id="argoBase64Sub" readonly style="min-height: 120px; font-size: 0.8rem;"></textarea>
          <button class="btn btn-ghost" onclick="copyText('argoBase64Sub')" style="margin-top: 0.5rem; width: 100%;">複製全部節點</button>
        </div>
      </div>
    </section>

    <!-- 已儲存的配置 -->
    <section class="panel">
      <div class="panel-header">
        <h2 class="panel-title">
          <svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>
          已儲存的配置
        </h2>
        <div id="favHeaderActions" style="display: flex; gap: 8px;"></div>
      </div>
      
      <div id="favGrid"></div>
    </section>

    <!-- 查看操作日誌 -->
    <section class="panel" id="logsPanel" style="display: none;">
      <div class="panel-header" id="logsPanelHeader">
        <h2 class="panel-title">
          <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
          查看操作日誌
        </h2>
        <div style="display: flex; gap: 8px;">
          <button class="btn btn-ghost" id="refreshLogsBtn" onclick="refreshLogsNow()" title="立即刷新日誌">
            <svg viewBox="0 0 24 24" style="width:16px;height:16px"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
            刷新
          </button>
          <button class="btn btn-ghost" id="toggleLogsBtn" onclick="toggleLogsCollapse()" title="收合 / 展開">
            <svg id="toggleLogsIcon" viewBox="0 0 24 24" style="width:16px;height:16px;transition:transform 0.2s"><polyline points="6 9 12 15 18 9"></polyline></svg>
            <span id="toggleLogsText">收合</span>
          </button>
        </div>
      </div>
      <div id="logsBody">
        <div id="logsTableContainer"></div>
        <div class="logs-footer" id="logsFooter">
          <span class="logs-note">因為 KV 空間與 Workers CPU 限制，只保留最新 200 筆操作日誌，超過該數量會自動清理最舊的日誌記錄。</span>
          <button class="btn btn-primary" style="width: auto; padding: 0.65rem 1.25rem; font-size: 0.9rem;" onclick="openLogsModal()">全部日誌</button>
        </div>
      </div>
    </section>

    <!-- 消息通知設定 -->
    <section class="panel" id="tgPanel" style="display: none;">
      <div class="panel-header" id="tgPanelHeader">
        <h2 class="panel-title">
          <svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>
          消息通知設定
        </h2>
        <div style="display: flex; gap: 8px;">
          <button class="btn btn-ghost" id="toggleTgBtn" onclick="toggleTgCollapse()" title="收合 / 展開">
            <svg id="toggleTgIcon" viewBox="0 0 24 24" style="width:16px;height:16px;transition:transform 0.2s"><polyline points="6 9 12 15 18 9"></polyline></svg>
            <span id="toggleTgText">收合</span>
          </button>
        </div>
      </div>
      <div id="tgBody">
        <div class="tg-control-row">
          <div class="tg-left-group">
            <span class="tg-label-text">Telegram Bot 通知設定</span>
            <label class="tg-checkbox-label" for="tgEnabledCheckbox">
              <input type="checkbox" id="tgEnabledCheckbox" onchange="toggleTgEnabled(this)">
              <span>啟用</span>
            </label>
            <span class="badge" id="tgStatusBadge" style="display: none;"></span>
          </div>
          <div class="tg-actions-group">
            <button class="btn btn-ghost" onclick="openTgHelpModal()" title="查看申請教學與設定說明" style="padding: 0.5rem 0.7rem; font-weight: 700;">?</button>
            <button class="btn btn-primary" style="width: auto; padding: 0.55rem 1rem; font-size: 0.85rem;" onclick="openTgModal()">
              <svg viewBox="0 0 24 24" style="width:16px;height:16px"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
              參數配置
            </button>
            <button class="btn btn-ghost btn-danger" onclick="clearTgConfig()">
              <svg viewBox="0 0 24 24" style="width:16px;height:16px"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
              清除配置
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>

  <!-- Argo 隧道 2.0 ? 詳細說明彈窗 -->
  <div class="modal-overlay" id="argoHelpModal">
    <div class="modal-content" style="max-width: 640px;">
      <div class="panel-header" style="margin-bottom: 1.25rem;">
        <h3 class="panel-title">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
          Argo 隧道 2.0 使用說明與部署教學
        </h3>
      </div>
      <div class="tg-help-box">
        <div class="tg-help-step">
          <div class="tg-help-step-title">一、什麼是 Argo 隧道 2.0？（適用協議與前提）</div>
          <div>
            將 VPS 上原本容易被阻斷或延遲較高的節點，透過 <code>cloudflared</code> 加密隧道接入 Cloudflare 邊緣節點（Anycast），實現隱藏真實 VPS IP 與優選 IP 加速。<br>
            • <strong>支援協議</strong>：僅支援 <code>VLESS</code> 與 <code>VMess</code>（建議使用 <code>ws</code> WebSocket 傳輸；Reality / gRPC 無法經過 Cloudflare 代理）。<br>
            • <strong>第一步操作</strong>：先在頁面最上方輸入框貼入原始節點或訂閱網址，再點擊「第一步」按鈕載入並勾選欲轉換的節點。
          </div>
        </div>
        <div class="tg-help-step">
          <div class="tg-help-step-title">二、兩種隧道模式比較（臨時 vs 固定）</div>
          <div>
            • <strong>臨時隧道模式 (Quick Tunnel)</strong>：將「Token」與「自訂域名」<strong>皆留空</strong>。不需自己買網域，VPS 執行腳本後會自動申請隨機 <code>*.trycloudflare.com</code> 域名。<br>
              <em>⚠️ 注意：VPS 重啟或隧道服務重啟後臨時域名會刷新，執行完腳本請從 VPS 終端機複製新域名，手動替換輸出節點中的提示域名。</em><br>
            • <strong>固定隧道模式 (Named Tunnel)</strong>：需先於 Cloudflare Zero Trust 後台建立 Tunnel 取得 <strong>Token</strong>，並綁定您自己的域名（例如 <code>argo.yourdomain.com</code> 指向本地 <code>http://127.0.0.1:連接埠</code>）。生成後可直接取得永久可用的節點連結。
          </div>
        </div>
        <div class="tg-help-step">
          <div class="tg-help-step-title">三、本地連接埠與優選 IP 填寫指南</div>
          <div>
            • <strong>VPS 本地監聽連接埠</strong>：填寫 VPS 上 Xray / Sing-Box 實際監聽的連接埠（預設自動帶入所選節點 Port，如 <code>8080</code>）。部署腳本會自動探測本機監聽狀態、智慧偵測 TLS 與自動重寫 Origin Host。<br>
            • <strong>Cloudflare 優選 IP / 優選域名（選填）</strong>：填入 Cloudflare Clean IP（如 <code>104.16.80.1</code>）或優選官方網域（如 <code>www.visa.com</code>、<code>icook.hk</code>），系統會將連接目標替換為優選 IP 並保留 Argo 網域作為 <code>SNI/Host</code>，顯著降低延遲。
          </div>
        </div>
        <div class="tg-help-step">
          <div class="tg-help-step-title">四、VPS 一鍵部署注意事項</div>
          <div>
            1. 產生的一鍵指令 <code>curl -sSL ... | bash</code> 快取有效期為 <strong>1 小時 (3600 秒)</strong>。<br>
            2. 請務必使用 <strong><code>root</code> 權限</strong>於目標節點的 Linux (<code>amd64</code>) VPS 上執行，腳本會自動安裝 <code>cloudflared</code> 並註冊為開機自啟的 systemd 服務。
          </div>
        </div>
      </div>
      <div class="modal-footer" style="margin-top: 1.5rem;">
        <button class="btn btn-primary" onclick="closeArgoHelpModal()" style="width: auto; padding: 0.65rem 1.5rem; font-size: 0.95rem;">我知道了</button>
      </div>
    </div>
  </div>

  <!-- 全部日誌彈窗 -->
  <div class="modal-overlay" id="logsModal">
    <div class="modal-content logs-modal-content">
      <div class="panel-header" style="margin-bottom: 1.25rem;">
        <h3 class="panel-title">
          <svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
          所有操作日誌
        </h3>
        <div style="display: flex; gap: 8px;">
          <button class="btn btn-ghost" onclick="refreshLogsNow()" title="立即刷新">
            <svg viewBox="0 0 24 24" style="width:16px;height:16px"><polyline points="23 4 23 10 17 10"></polyline><polyline points="1 20 1 14 7 14"></polyline><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path></svg>
            刷新
          </button>
        </div>
      </div>
      <div class="logs-modal-scroll" id="allLogsTableContainer"></div>
      <div class="modal-footer" style="margin-top: 1.5rem; justify-content: space-between; flex-wrap: wrap;">
        <button class="btn btn-ghost btn-danger" onclick="clearLogs()">
          <svg viewBox="0 0 24 24" style="width:16px;height:16px"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          清空日誌
        </button>
        <button class="btn btn-primary" onclick="closeLogsModal()" style="width: auto; padding: 0.65rem 1.5rem; font-size: 0.95rem;">關閉</button>
      </div>
    </div>
  </div>

  <!-- Telegram Bot 參數配置彈窗 -->
  <div class="modal-overlay" id="tgModal">
    <div class="modal-content" style="max-width: 540px;">
      <div class="panel-header" style="margin-bottom: 1.25rem;">
        <h3 class="panel-title">
          <svg viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
          Telegram Bot 參數配置
        </h3>
        <button class="btn btn-ghost" onclick="openTgHelpModal()" title="查看設定教學" style="padding: 0.4rem 0.65rem; font-weight: 700;">?</button>
      </div>
      <div class="form-group">
        <label for="tgBotTokenInput">Bot Token</label>
        <input type="password" id="tgBotTokenInput" placeholder="例如: 123456789:AAHxxxxxxxxxxxxxxxxxxxx">
        <div class="hint" id="tgTokenHint">若已配置過 Token，留空不填代表維持原本設定的密鑰。</div>
      </div>
      <div class="form-group">
        <label for="tgChatIdInput">Chat ID</label>
        <input type="text" id="tgChatIdInput" placeholder="例如: 987654321 或 -1001234567890">
        <div class="hint">啟用後將自動推送所有事件通知（含操作類型、時間 UTC+8、IP、地區、ASN、URL 與 UA）。</div>
      </div>
      <div class="modal-footer" style="margin-top: 1.75rem; justify-content: space-between; flex-wrap: wrap;">
        <button class="btn btn-ghost" id="tgTestBtn" onclick="testTgConfig()">
          <svg viewBox="0 0 24 24" style="width:16px;height:16px"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
          發送測試訊息
        </button>
        <div style="display: flex; gap: 10px;">
          <button class="btn btn-ghost" onclick="closeTgModal()">取消</button>
          <button class="btn btn-primary" onclick="saveTgConfig()" style="width: auto; padding: 0.65rem 1.5rem; font-size: 0.95rem;">儲存</button>
        </div>
      </div>
    </div>
  </div>

  <!-- Telegram Bot ? 說明教學彈窗 -->
  <div class="modal-overlay" id="tgHelpModal">
    <div class="modal-content" style="max-width: 600px;">
      <div class="panel-header" style="margin-bottom: 1.25rem;">
        <h3 class="panel-title">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"></circle><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"></path><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
          Telegram Bot 申請與設定說明
        </h3>
      </div>
      <div class="tg-help-box">
        <div class="tg-help-step">
          <div class="tg-help-step-title">第一步：申請機器人並取得 Bot Token</div>
          <div>
            1. 在 Telegram 搜尋並開啟官方帳號 <code>@BotFather</code>。<br>
            2. 發送指令 <code>/newbot</code>，依提示輸入機器人的顯示名稱與用戶名（用戶名必須以 <code>bot</code> 結尾，例如 <code>my_sub_alert_bot</code>）。<br>
            3. 建立成功後，複製訊息中類似 <code>123456789:AAHxxx...</code> 的字串，填入 <strong>Bot Token</strong>。
          </div>
        </div>
        <div class="tg-help-step">
          <div class="tg-help-step-title">第二步：查詢個人或群組 Chat ID</div>
          <div>
            1. 在 Telegram 搜尋並開啟 <code>@userinfobot</code>（或 <code>@getidsbot</code>），點擊 <code>Start</code>。<br>
            2. 機器人會回覆一串純數字 <code>Id</code>（例如 <code>987654321</code>），填入 <strong>Chat ID</strong>。<br>
            3. 若要通知至群組，請先將機器人加入群組並查出以 <code>-100</code> 開頭的群組 ID。
          </div>
        </div>
        <div class="tg-help-step">
          <div class="tg-help-step-title">第三步：必做！先啟動機器人對話</div>
          <div>
            設定完成前，請務必親自搜尋並開啟您剛建立的機器人視窗，點擊底部的 <strong><code>Start</code></strong>（發送 <code>/start</code>）。<br>
            若未先主動發起對話，Telegram 安全機制會阻擋機器人主動傳訊（測試時將顯示 Forbidden 錯誤）。
          </div>
        </div>
        <div class="tg-help-step">
          <div class="tg-help-step-title">第四步：測試與安全機制</div>
          <div>
            填妥後點擊 <strong>「發送測試訊息」</strong> 驗證連線正常即可儲存。所有憑證皆受 <code>PAGE_PASSWORD</code> 保護並儲存於 Cloudflare KV，讀取時會自動遮罩敏感字元。
          </div>
        </div>
      </div>
      <div class="modal-footer" style="margin-top: 1.5rem;">
        <button class="btn btn-primary" onclick="closeTgHelpModal()" style="width: auto; padding: 0.65rem 1.5rem; font-size: 0.95rem;">我知道了</button>
      </div>
    </div>
  </div>

  <!-- 新增 / 編輯配置彈窗 -->
  <div class="modal-overlay" id="modal">
    <div class="modal-content">
      <h3 id="modalTitle" style="margin-bottom: 1rem;">新增配置</h3>
      <div class="form-group"><label>配置名稱</label><input type="text" id="favName"></div>
      <div class="form-group"><label>節點內容 / 訂閱連結</label><textarea id="favUrl"></textarea></div>
      <div class="form-group"><label>保留關鍵字</label><input type="text" id="favInclude"></div>
      <div class="form-group"><label>排除關鍵字</label><input type="text" id="favExclude"></div>
      <div class="form-group"><label>名稱替換規則</label><input type="text" id="favRename"></div>
      <div class="form-group">
        <label for="favToken">自訂存取 Token (選填，設定後原裸短連結將失效，必須帶 ?token= 才可存取)</label>
        <div class="cmd-group" style="margin-top: 0;">
          <input type="text" id="favToken" placeholder="留空表示維持一般短連結；點擊右側隨機生成高強度 Token">
          <button type="button" class="btn btn-ghost" onclick="generateRandomToken('favToken')">
            <svg viewBox="0 0 24 24" style="width:16px;height:16px"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>
            隨機生成
          </button>
        </div>
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" onclick="closeModal()">取消</button>
        <button class="btn btn-primary" onclick="saveFav()" style="width: auto;">儲存</button>
      </div>
    </div>
  </div>

  <div class="toast" id="toast">
    <svg viewBox="0 0 24 24"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
    <span id="toastMsg">提示訊息</span>
  </div>
`;

````

## File: src/ui/script.ts
````ts
// src/ui/script.ts
export const UI_SCRIPT = `
    var favs = [];
    var operationLogs = [];
    var tgConfigState = { enabled: false, hasToken: false, maskedToken: '', chatId: '' };
    var isFavLocked = false;
    var isLogsUnconfigured = false;
    var isLogsCollapsed = false;
    var isTgCollapsed = false;
    var parsedArgoNodesCache = [];
    var lastLogsFetchAt = 0;

    function escapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function utf8ToBase64Client(str) {
      try {
        return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, function(_, p1) {
          return String.fromCharCode(parseInt(p1, 16));
        }));
      } catch {
        return btoa(str);
      }
    }

    function getStoredPwd() {
      return localStorage.getItem('sub_fav_pwd') || '';
    }

    function showToast(msg, isSuccess) {
      if (isSuccess === undefined) isSuccess = true;
      var t = document.getElementById('toast');
      var m = document.getElementById('toastMsg');
      m.textContent = msg;
      t.className = 'toast show ' + (isSuccess ? 'success' : 'error');
      setTimeout(function() {
        t.className = 'toast';
      }, 3000);
    }

    function parseErrorResponse(resp, fallbackMsg) {
      return resp.text().then(function(txt) {
        var detail = txt;
        try {
          var parsed = JSON.parse(txt);
          if (parsed && parsed.error) detail = parsed.error;
        } catch {}
        return detail || fallbackMsg || ('HTTP ' + resp.status);
      }).catch(function() {
        return fallbackMsg || ('HTTP ' + resp.status);
      });
    }

    function generateRandomToken(targetId) {
      var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      var bytes = new Uint8Array(24);
      window.crypto.getRandomValues(bytes);
      var token = '';
      for (var i = 0; i < bytes.length; i++) {
        token += chars.charAt(bytes[i] % chars.length);
      }
      var el = document.getElementById(targetId);
      if (el) {
        el.value = token;
        showToast('已生成 24 位高強度隨機 Token');
      }
    }

    function copyResult(id) {
      var input = document.getElementById(id);
      if (!input || !input.value) return;
      input.select();
      navigator.clipboard.writeText(input.value).then(function() {
        showToast('已複製訂閱連結至剪貼簿！');
      }).catch(function() {
        document.execCommand('copy');
        showToast('已複製訂閱連結至剪貼簿！');
      });
    }

    function copyText(id) {
      var el = document.getElementById(id);
      if (!el) return;
      var text = el.value || el.textContent;
      navigator.clipboard.writeText(text).then(function() {
        showToast('複製成功！');
      }).catch(function() {
        showToast('複製失敗，請手動複製', false);
      });
    }

    function openModal() {
      document.getElementById('modalTitle').textContent = '新增配置';
      document.getElementById('favName').value = '';
      document.getElementById('favUrl').value = '';
      document.getElementById('favInclude').value = '';
      document.getElementById('favExclude').value = '';
      document.getElementById('favRename').value = '';
      document.getElementById('favToken').value = '';
      document.getElementById('modal').dataset.edit = '';
      document.getElementById('modal').dataset.origName = '';
      document.getElementById('modal').classList.add('show');
    }

    function closeModal() {
      document.getElementById('modal').classList.remove('show');
    }

    function openArgoHelpModal() {
      document.getElementById('argoHelpModal').classList.add('show');
    }

    function closeArgoHelpModal() {
      document.getElementById('argoHelpModal').classList.remove('show');
    }

    function loadFavs(isInitialLogin) {
      var pwd = getStoredPwd();
      var reqHeaders = { 'X-Password': pwd };
      if (isInitialLogin && pwd) {
        reqHeaders['X-Login-Attempt'] = '1';
      }

      fetch('/favs?t=' + Date.now(), {
        headers: reqHeaders
      }).then(function(resp) {
        if (resp.status === 401) {
          isFavLocked = true;
          renderLockScreen();
          hideLogsPanel();
          hideTgPanel();
          return;
        }
        if (resp.ok) {
          resp.json().then(function(data) {
            favs = data;
            isFavLocked = false;
            renderFavs();
            loadLogs();
            loadTgConfig();
          });
        } else {
          renderErrorScreen('載入配置失敗 (HTTP ' + resp.status + ')');
        }
      }).catch(function() {
        renderErrorScreen('網路連線失敗');
      });
    }

    function hideLogsPanel() {
      operationLogs = [];
      var panel = document.getElementById('logsPanel');
      if (panel) panel.style.display = 'none';
      closeLogsModal();
    }

    function hideTgPanel() {
      tgConfigState = { enabled: false, hasToken: false, maskedToken: '', chatId: '' };
      var panel = document.getElementById('tgPanel');
      if (panel) panel.style.display = 'none';
      closeTgModal();
      closeTgHelpModal();
    }

    function loadTgConfig() {
      var pwd = getStoredPwd();
      var panel = document.getElementById('tgPanel');

      fetch('/tg-config?t=' + Date.now(), {
        headers: { 'X-Password': pwd }
      }).then(function(resp) {
        if (resp.status === 403 || resp.status === 401) {
          hideTgPanel();
          return;
        }
        if (resp.ok) {
          resp.json().then(function(data) {
            tgConfigState = data || { enabled: false, hasToken: false, maskedToken: '', chatId: '' };
            panel.style.display = 'block';
            renderTgPanel();
          });
        }
      }).catch(function() {
        hideTgPanel();
      });
    }

    function renderTgPanel() {
      var cb = document.getElementById('tgEnabledCheckbox');
      var badge = document.getElementById('tgStatusBadge');
      if (cb) cb.checked = Boolean(tgConfigState.enabled);

      if (badge) {
        if (tgConfigState.hasToken && tgConfigState.chatId) {
          badge.style.display = 'inline-block';
          badge.textContent = tgConfigState.enabled ? '已配置 · 運行中' : '已配置 · 已暫停';
          if (tgConfigState.enabled) {
            badge.style.background = 'rgba(16, 185, 129, 0.14)';
            badge.style.color = '#6ee7b7';
            badge.style.borderColor = 'rgba(16, 185, 129, 0.35)';
          } else {
            badge.style.background = 'rgba(59, 130, 246, 0.14)';
            badge.style.color = '#93c5fd';
            badge.style.borderColor = 'rgba(96, 165, 250, 0.3)';
          }
        } else {
          badge.style.display = 'inline-block';
          badge.textContent = '未配置';
          badge.style.background = 'rgba(148, 163, 184, 0.12)';
          badge.style.color = 'var(--text-muted)';
          badge.style.borderColor = 'rgba(148, 163, 184, 0.24)';
        }
      }
    }

    function toggleTgCollapse() {
      isTgCollapsed = !isTgCollapsed;
      var header = document.getElementById('tgPanelHeader');
      var body = document.getElementById('tgBody');
      var icon = document.getElementById('toggleTgIcon');
      var text = document.getElementById('toggleTgText');
      if (isTgCollapsed) {
        body.style.display = 'none';
        header.style.marginBottom = '0';
        icon.style.transform = 'rotate(-90deg)';
        if (text) text.textContent = '展開';
      } else {
        body.style.display = 'block';
        header.style.marginBottom = '1.25rem';
        icon.style.transform = 'rotate(0deg)';
        if (text) text.textContent = '收合';
      }
    }

    function toggleTgEnabled(checkbox) {
      var targetEnabled = checkbox.checked;
      if (targetEnabled && (!tgConfigState.hasToken || !tgConfigState.chatId)) {
        checkbox.checked = false;
        showToast('請先完成參數配置（Bot Token 與 Chat ID）', false);
        openTgModal();
        return;
      }

      var pwd = getStoredPwd();
      fetch('/tg-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Password': pwd
        },
        body: JSON.stringify({ enabled: targetEnabled })
      }).then(function(resp) {
        if (!resp.ok) {
          return parseErrorResponse(resp, '更新失敗').then(function(msg) {
            throw new Error(msg);
          });
        }
        return resp.json();
      }).then(function(data) {
        tgConfigState = data;
        renderTgPanel();
        showToast(tgConfigState.enabled ? '已啟用 Telegram 通知' : '已暫停 Telegram 通知');
      }).catch(function(e) {
        checkbox.checked = !targetEnabled;
        showToast(e.message, false);
      });
    }

    function openTgModal() {
      var tokenInput = document.getElementById('tgBotTokenInput');
      var chatIdInput = document.getElementById('tgChatIdInput');
      var hint = document.getElementById('tgTokenHint');

      tokenInput.value = '';
      if (tgConfigState.hasToken) {
        tokenInput.placeholder = '已設定 (' + tgConfigState.maskedToken + ')，留空保留原 Token';
        hint.textContent = '目前已有儲存的 Bot Token (' + tgConfigState.maskedToken + ')，留空代表維持原密鑰不變。';
      } else {
        tokenInput.placeholder = '例如: 123456789:AAHxxxxxxxxxxxxxxxxxxxx';
        hint.textContent = '請從 @BotFather 取得 Bot Token。';
      }
      chatIdInput.value = tgConfigState.chatId || '';
      document.getElementById('tgModal').classList.add('show');
    }

    function closeTgModal() {
      document.getElementById('tgModal').classList.remove('show');
    }

    function openTgHelpModal() {
      document.getElementById('tgHelpModal').classList.add('show');
    }

    function closeTgHelpModal() {
      document.getElementById('tgHelpModal').classList.remove('show');
    }

    function saveTgConfig() {
      var tokenVal = document.getElementById('tgBotTokenInput').value.trim();
      var chatIdVal = document.getElementById('tgChatIdInput').value.trim();

      if (!tgConfigState.hasToken && !tokenVal) {
        return showToast('請輸入 Bot Token', false);
      }
      if (!chatIdVal) {
        return showToast('請輸入 Chat ID', false);
      }

      var pwd = getStoredPwd();
      var shouldEnable = tgConfigState.hasToken ? tgConfigState.enabled : true;

      fetch('/tg-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Password': pwd
        },
        body: JSON.stringify({
          enabled: shouldEnable,
          botToken: tokenVal,
          chatId: chatIdVal
        })
      }).then(function(resp) {
        if (!resp.ok) {
          return parseErrorResponse(resp, '儲存失敗').then(function(msg) {
            throw new Error(msg);
          });
        }
        return resp.json();
      }).then(function(data) {
        tgConfigState = data;
        renderTgPanel();
        closeTgModal();
        showToast('Telegram 通知參數已儲存！');
      }).catch(function(e) {
        showToast('儲存失敗: ' + e.message, false);
      });
    }

    function testTgConfig() {
      var tokenVal = document.getElementById('tgBotTokenInput').value.trim();
      var chatIdVal = document.getElementById('tgChatIdInput').value.trim();

      if (!tgConfigState.hasToken && !tokenVal) {
        return showToast('請先輸入 Bot Token', false);
      }
      if (!chatIdVal && !tgConfigState.chatId) {
        return showToast('請先輸入 Chat ID', false);
      }

      var btn = document.getElementById('tgTestBtn');
      var oldHtml = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = '發送中...';

      var pwd = getStoredPwd();
      fetch('/tg-test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Password': pwd
        },
        body: JSON.stringify({
          botToken: tokenVal,
          chatId: chatIdVal
        })
      }).then(function(resp) {
        return resp.json().then(function(data) {
          if (!resp.ok || !data.ok) {
            throw new Error(data.error || '發送失敗');
          }
          showToast('測試訊息已發送，請檢查 Telegram！');
        });
      }).catch(function(e) {
        showToast('測試失敗: ' + e.message, false);
      }).finally(function() {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
      });
    }

    function clearTgConfig() {
      if (!confirm('確定要清除 Telegram 通知配置嗎？')) return;
      var pwd = getStoredPwd();
      fetch('/tg-config', {
        method: 'DELETE',
        headers: { 'X-Password': pwd }
      }).then(function(resp) {
        if (resp.ok) {
          return resp.json().then(function(data) {
            tgConfigState = data;
            renderTgPanel();
            showToast('已清除 Telegram 通知配置');
          });
        } else {
          return parseErrorResponse(resp, '清除失敗').then(function(msg) {
            showToast('清除失敗：' + msg, false);
          });
        }
      }).catch(function(e) {
        showToast('清除失敗: ' + e.message, false);
      });
    }

    function loadLogs(showSuccessToast) {
      var pwd = getStoredPwd();
      var panel = document.getElementById('logsPanel');
      var container = document.getElementById('logsTableContainer');
      var footer = document.getElementById('logsFooter');
      lastLogsFetchAt = Date.now();

      fetch('/logs?t=' + Date.now(), {
        headers: { 'X-Password': pwd }
      }).then(function(resp) {
        if (resp.status === 403) {
          isLogsUnconfigured = true;
          panel.style.display = 'block';
          footer.style.display = 'none';
          container.innerHTML = '<div class="empty-state" style="padding: 1.5rem;">🔒 未設定管理密碼 (PAGE_PASSWORD)，基於隱私保護，操作日誌與消息通知功能預設禁用。<br>請至 Cloudflare Workers 設定 PAGE_PASSWORD 環境變數即可自動啟用。</div>';
          return;
        }
        if (resp.status === 401) {
          hideLogsPanel();
          return;
        }
        if (resp.ok) {
          isLogsUnconfigured = false;
          resp.json().then(function(data) {
            operationLogs = Array.isArray(data) ? data : [];
            panel.style.display = 'block';
            footer.style.display = 'flex';
            renderCompactLogs();
            if (document.getElementById('logsModal').classList.contains('show')) {
              renderAllLogsModal();
            }
            if (showSuccessToast) {
              showToast('已同步最新操作日誌');
            }
          });
        }
      }).catch(function() {
        hideLogsPanel();
      });
    }

    function refreshLogsNow() {
      loadLogs(true);
    }

    function getLogBadgeClass(action) {
      if (action === '獲取訂閱') return 'log-badge log-badge-sub';
      if (action === '登入後台') return 'log-badge log-badge-login';
      if (action === '登入失敗' || action === '異常存取') return 'log-badge log-badge-fail';
      return 'log-badge log-badge-edit';
    }

    function renderCompactLogs() {
      var container = document.getElementById('logsTableContainer');
      if (!operationLogs || operationLogs.length === 0) {
        container.innerHTML = '<div class="empty-state" style="padding: 1.5rem;">尚無任何操作日誌記錄</div>';
        return;
      }

      var previewLogs = operationLogs.slice(0, 5);
      var html = '<div class="logs-table-wrap"><table class="logs-table">' +
        '<thead><tr>' +
          '<th>時間 (UTC+8)</th>' +
          '<th>IP</th>' +
          '<th>地區</th>' +
          '<th>操作</th>' +
        '</tr></thead><tbody>';

      for (var i = 0; i < previewLogs.length; i++) {
        var item = previewLogs[i];
        html += '<tr>' +
          '<td class="logs-mono" style="white-space:nowrap;">' + escapeHtml(item.time) + '</td>' +
          '<td class="logs-mono">' + escapeHtml(item.ip) + '</td>' +
          '<td>' + escapeHtml(item.region) + '</td>' +
          '<td><span class="' + getLogBadgeClass(item.action) + '">' + escapeHtml(item.action) + '</span></td>' +
        '</tr>';
      }

      html += '</tbody></table></div>';
      container.innerHTML = html;
    }

    function renderAllLogsModal() {
      var container = document.getElementById('allLogsTableContainer');
      if (!operationLogs || operationLogs.length === 0) {
        container.innerHTML = '<div class="empty-state" style="border: none;">目前沒有任何操作日誌記錄</div>';
        return;
      }

      var html = '<table class="logs-table">' +
        '<thead><tr>' +
          '<th>時間 (UTC+8)</th>' +
          '<th>IP</th>' +
          '<th>地區</th>' +
          '<th>ASN</th>' +
          '<th>操作</th>' +
          '<th>URL</th>' +
          '<th>UA</th>' +
        '</tr></thead><tbody>';

      for (var i = 0; i < operationLogs.length; i++) {
        var item = operationLogs[i];
        html += '<tr>' +
          '<td class="logs-mono" style="white-space:nowrap;">' + escapeHtml(item.time) + '</td>' +
          '<td class="logs-mono" style="white-space:nowrap;">' + escapeHtml(item.ip) + '</td>' +
          '<td style="white-space:nowrap;">' + escapeHtml(item.region) + '</td>' +
          '<td class="logs-mono" style="min-width:140px;">' + escapeHtml(item.asn) + '</td>' +
          '<td><span class="' + getLogBadgeClass(item.action) + '">' + escapeHtml(item.action) + '</span></td>' +
          '<td class="logs-url-cell">' + escapeHtml(item.url) + '</td>' +
          '<td class="logs-ua-cell">' + escapeHtml(item.ua) + '</td>' +
        '</tr>';
      }

      html += '</tbody></table>';
      container.innerHTML = html;
    }

    function toggleLogsCollapse() {
      isLogsCollapsed = !isLogsCollapsed;
      var header = document.getElementById('logsPanelHeader');
      var body = document.getElementById('logsBody');
      var icon = document.getElementById('toggleLogsIcon');
      var text = document.getElementById('toggleLogsText');
      if (isLogsCollapsed) {
        body.style.display = 'none';
        header.style.marginBottom = '0';
        icon.style.transform = 'rotate(-90deg)';
        if (text) text.textContent = '展開';
      } else {
        body.style.display = 'block';
        header.style.marginBottom = '1.25rem';
        icon.style.transform = 'rotate(0deg)';
        if (text) text.textContent = '收合';
      }
    }

    function openLogsModal() {
      renderAllLogsModal();
      document.getElementById('logsModal').classList.add('show');
      loadLogs();
    }

    function closeLogsModal() {
      document.getElementById('logsModal').classList.remove('show');
    }

    function clearLogs() {
      if (!confirm('確定要清空所有操作日誌嗎？此動作無法復原。')) return;
      var pwd = getStoredPwd();
      fetch('/logs', {
        method: 'DELETE',
        headers: { 'X-Password': pwd }
      }).then(function(resp) {
        if (resp.ok) {
          operationLogs = [];
          renderCompactLogs();
          renderAllLogsModal();
          showToast('已清空所有操作日誌');
        } else {
          return parseErrorResponse(resp, '清空失敗').then(function(msg) {
            showToast('清空失敗：' + msg, false);
          });
        }
      }).catch(function(e) {
        showToast('清空失敗: ' + e.message, false);
      });
    }

    function renderLockScreen() {
      var headerActions = document.getElementById('favHeaderActions');
      headerActions.innerHTML = '';

      var grid = document.getElementById('favGrid');
      grid.className = '';
      grid.innerHTML = '<div class="lock-card" id="lockCardElement">' +
        '<div class="lock-icon-badge">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">' +
            '<rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>' +
            '<path d="M7 11V7a5 5 0 0 1 10 0v4"></path>' +
          '</svg>' +
        '</div>' +
        '<div class="lock-title">私密配置與審計通知已鎖定</div>' +
        '<div class="lock-desc">此區域受管理密碼保護，請輸入密碼解鎖</div>' +
        '<div class="lock-form">' +
          '<input type="password" id="lockPwdInput" placeholder="請輸入管理密碼..." onkeydown="if(event.key===\\'Enter\\') unlockFavs()">' +
          '<button class="btn btn-primary" onclick="unlockFavs()">' +
            '<svg viewBox="0 0 24 24" style="width:16px;height:16px;margin-right:4px;"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>' +
            '解鎖全部功能' +
          '</button>' +
        '</div>' +
      '</div>';
    }

    function renderErrorScreen(msg) {
      document.getElementById('favHeaderActions').innerHTML = '';
      document.getElementById('favGrid').innerHTML = '<div class="empty-state">' + escapeHtml(msg) + '</div>';
    }

    function unlockFavs() {
      var input = document.getElementById('lockPwdInput');
      var pwd = input ? input.value.trim() : '';
      if (!pwd) {
        triggerShake();
        return showToast('請輸入管理密碼', false);
      }

      showToast('正在驗證密碼...');

      fetch('/favs?t=' + Date.now(), {
        headers: {
          'X-Password': pwd,
          'X-Login-Attempt': '1'
        }
      }).then(function(resp) {
        if (resp.ok) {
          localStorage.setItem('sub_fav_pwd', pwd);
          resp.json().then(function(data) {
            favs = data;
            isFavLocked = false;
            renderFavs();
            loadLogs();
            loadTgConfig();
            showToast('🔓 解鎖成功！已記住登入狀態');
          });
        } else {
          triggerShake();
          showToast('❌ 密碼錯誤，請重新輸入', false);
        }
      }).catch(function() {
        triggerShake();
        showToast('❌ 網路請求失敗', false);
      });
    }

    function triggerShake() {
      var el = document.getElementById('lockCardElement');
      if (el) {
        el.classList.add('shake');
        setTimeout(function() { el.classList.remove('shake'); }, 400);
      }
    }

    function lockFavs() {
      localStorage.removeItem('sub_fav_pwd');
      isFavLocked = true;
      hideLogsPanel();
      hideTgPanel();
      renderLockScreen();
      showToast('🔒 已鎖定配置、日誌與通知設定');
    }

    function renderFavs() {
      var headerActions = document.getElementById('favHeaderActions');
      headerActions.innerHTML = '<button class="btn btn-ghost" onclick="openModal()">' +
        '<svg viewBox="0 0 24 24" style="width:16px;height:16px"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>' +
        '新增配置' +
      '</button>' +
      '<button class="btn btn-ghost" onclick="lockFavs()" title="鎖定配置清單">' +
        '<svg viewBox="0 0 24 24" style="width:16px;height:16px"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>' +
        '鎖定' +
      '</button>';

      var grid = document.getElementById('favGrid');
      if (!favs || favs.length === 0) {
        grid.className = '';
        grid.innerHTML = '<div class="empty-state">目前尚未儲存配置，請點擊上方按鈕新增</div>';
        return;
      }

      grid.className = 'fav-grid';
      var html = '';
      for (var i = 0; i < favs.length; i++) {
        var f = favs[i];
        var includeBadge = f.include ? '<span class="badge" style="background: rgba(16, 185, 129, 0.14); color: #6ee7b7; border-color: rgba(16, 185, 129, 0.3); margin-right: 4px;">保: ' + escapeHtml(f.include) + '</span>' : '';
        var excludeBadge = f.exclude ? '<span class="badge" style="background: rgba(239, 68, 68, 0.14); color: #fca5a5; border-color: rgba(239, 68, 68, 0.3); margin-right: 4px;">排: ' + escapeHtml(f.exclude) + '</span>' : '';
        var renameBadge = f.rename ? '<span class="badge" style="background: rgba(59, 130, 246, 0.14); color: #93c5fd; border-color: rgba(96, 165, 250, 0.3); margin-right: 4px;">替: ' + escapeHtml(f.rename) + '</span>' : '';
        var tokenBadge = f.token ? '<span class="badge" style="background: rgba(245, 158, 11, 0.15); color: #fcd34d; border-color: rgba(245, 158, 11, 0.35);">🔒 Token 保護</span>' : '';

        html += '<div class="fav-card" onclick="useFav(' + i + ')">' +
          '<div class="fav-title">' +
            '<svg viewBox="0 0 24 24" style="width:16px;height:16px;color:#60a5fa"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>' +
            escapeHtml(f.name) +
          '</div>' +
          '<div class="fav-url">' + escapeHtml(f.url) + '</div>' +
          '<div style="display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px;">' +
            includeBadge + excludeBadge + renameBadge + tokenBadge +
          '</div>' +
          '<div class="fav-actions">' +
            '<button class="btn btn-ghost" onclick="event.stopPropagation(); editFav(' + i + ')">編輯</button>' +
            '<button class="btn btn-ghost btn-danger" onclick="event.stopPropagation(); deleteFav(' + i + ')">刪除</button>' +
          '</div>' +
        '</div>';
      }
      grid.innerHTML = html;
    }

    function useFav(index) {
      if (!favs[index]) return;
      var f = favs[index];
      document.getElementById('urlInput').value = f.url || '';
      document.getElementById('shortCode').value = f.name || '';
      document.getElementById('shortToken').value = f.token || '';
      document.getElementById('includeKeywords').value = f.include || '';
      document.getElementById('excludeKeywords').value = f.exclude || '';
      document.getElementById('renameKeywords').value = f.rename || '';
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('已載入配置：' + f.name);
      generate();
    }

    function editFav(index) {
      if (!favs[index]) return;
      var f = favs[index];
      document.getElementById('modalTitle').textContent = '編輯配置';
      document.getElementById('favName').value = f.name || '';
      document.getElementById('favUrl').value = f.url || '';
      document.getElementById('favInclude').value = f.include || '';
      document.getElementById('favExclude').value = f.exclude || '';
      document.getElementById('favRename').value = f.rename || '';
      document.getElementById('favToken').value = f.token || '';
      document.getElementById('modal').dataset.edit = index;
      document.getElementById('modal').dataset.origName = f.name || '';
      document.getElementById('modal').classList.add('show');
    }

    function deleteFav(index) {
      if (!confirm('確定要刪除這筆配置嗎？')) return;
      var pwd = getStoredPwd();
      var origName = favs[index] ? (favs[index].name || '') : '';
      fetch('/favs', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Password': pwd
        },
        body: JSON.stringify({ index: index, origName: origName })
      }).then(function(resp) {
        if (resp.ok) {
          loadFavs(false);
          showToast('已成功刪除配置');
        } else {
          return parseErrorResponse(resp, '刪除失敗').then(function(msg) {
            showToast('刪除失敗 (HTTP ' + resp.status + ')：' + msg, false);
          });
        }
      }).catch(function(e) {
        showToast('刪除失敗: ' + e.message, false);
      });
    }

    function saveFav() {
      var name = document.getElementById('favName').value.trim();
      var url = document.getElementById('favUrl').value.trim();
      var include = document.getElementById('favInclude').value.trim();
      var exclude = document.getElementById('favExclude').value.trim();
      var rename = document.getElementById('favRename').value.trim();
      var token = document.getElementById('favToken').value.trim();
      if (!name || !url) return showToast('請完整填寫名稱與節點內容', false);

      var modalEl = document.getElementById('modal');
      var editIndex = modalEl.dataset.edit;
      var origName = modalEl.dataset.origName || '';
      var pwd = getStoredPwd();
      var reqMethod = (editIndex !== '' && editIndex !== undefined) ? 'PUT' : 'POST';
      var reqBody = {
        name: name,
        url: url,
        include: include,
        exclude: exclude,
        rename: rename,
        token: token
      };
      if (reqMethod === 'PUT') {
        reqBody.index = parseInt(editIndex, 10);
        reqBody.origName = origName;
      }

      fetch('/favs', {
        method: reqMethod,
        headers: {
          'Content-Type': 'application/json',
          'X-Password': pwd
        },
        body: JSON.stringify(reqBody)
      }).then(function(resp) {
        if (resp.ok) {
          closeModal();
          loadFavs(false);
          showToast('配置儲存成功！');
        } else if (resp.status === 401) {
          showToast('儲存失敗：密碼錯誤或未授權，請先鎖定後重新登入', false);
        } else {
          return parseErrorResponse(resp, '伺服器處理錯誤').then(function(msg) {
            showToast('儲存失敗 (HTTP ' + resp.status + ')：' + msg, false);
          });
        }
      }).catch(function(e) {
        showToast('儲存失敗，網路異常: ' + e.message, false);
      });
    }

    function generate() {
      var raw = document.getElementById('urlInput').value.trim();
      if (!raw) return showToast('請先輸入節點連結或訂閱網址', false);

      var host = window.location.origin;
      var shortCode = document.getElementById('shortCode').value.trim();
      var shortToken = document.getElementById('shortToken').value.trim();
      var include = document.getElementById('includeKeywords').value.trim();
      var exclude = document.getElementById('excludeKeywords').value.trim();
      var rename = document.getElementById('renameKeywords').value.trim();

      var proceed = function(baseUrl) {
        var sep = baseUrl.indexOf('?') !== -1 ? '&' : '?';

        var buildUrl = function(target) {
          if (!target) return baseUrl;
          return baseUrl + sep + 'target=' + target;
        };

        document.getElementById('adaptiveUrl').value = buildUrl('');
        document.getElementById('clashUrl').value = buildUrl('clash');
        document.getElementById('singboxUrl').value = buildUrl('singbox');
        document.getElementById('surgeUrl').value = buildUrl('surge');
        document.getElementById('quanxUrl').value = buildUrl('quanx');
        document.getElementById('loonUrl').value = buildUrl('loon');
        document.getElementById('base64Url').value = buildUrl('base64');
        document.getElementById('honkUrl').value = buildUrl('honk');

        document.getElementById('results').classList.add('show');
        showToast('全客戶端連結生成完畢！');
      };

      if (shortCode) {
        showToast('正在儲存短代碼配置...');
        fetch('/save', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Password': getStoredPwd()
          },
          body: JSON.stringify({
            path: shortCode,
            content: raw,
            include: include,
            exclude: exclude,
            rename: rename,
            token: shortToken
          })
        }).then(function(resp) {
          if (!resp.ok) {
            return parseErrorResponse(resp, 'HTTP ' + resp.status).then(function(msg) {
              throw new Error(msg);
            });
          }
          var targetBase = host + '/' + encodeURIComponent(shortCode);
          if (shortToken) {
            targetBase += '?token=' + encodeURIComponent(shortToken);
          }
          proceed(targetBase);
          if (!isFavLocked) {
            loadFavs(false);
          }
        }).catch(function(err) {
          showToast('短連結儲存失敗: ' + err.message, false);
        });
      } else {
        var bUrl = host + '/?url=' + encodeURIComponent(raw);
        if (include) bUrl += '&include=' + encodeURIComponent(include);
        if (exclude) bUrl += '&exclude=' + encodeURIComponent(exclude);
        if (rename) bUrl += '&rename=' + encodeURIComponent(rename);
        proceed(bUrl);
      }
    }

    function showQr(id, clientType) {
      if (!clientType) clientType = 'auto';
      var rawUrl = document.getElementById(id).value;
      if (!rawUrl) return showToast('請先生成訂閱連結', false);

      var profileName = document.getElementById('shortCode').value.trim();
      if (!profileName) {
        try {
          var u = new URL(rawUrl);
          profileName = decodeURIComponent(u.pathname.slice(1)) || 'SubConverter';
        } catch {
          profileName = 'SubConverter';
        }
      }

      var cleanHttpUrl = rawUrl.split('#')[0];
      var qrTargetText = cleanHttpUrl;
      var deepLink = cleanHttpUrl;
      var displayTitle = '掃碼導入配置';
      var clientName = '客戶端';

      if (clientType === 'singbox') {
        deepLink = 'sing-box://import-remote-profile?url=' + encodeURIComponent(cleanHttpUrl) + '#' + encodeURIComponent(profileName);
        qrTargetText = deepLink;
        displayTitle = 'Sing-Box 專屬掃碼導入';
        clientName = 'Sing-Box';
      } else if (clientType === 'clash') {
        deepLink = 'clash://install-config?url=' + encodeURIComponent(cleanHttpUrl) + '&name=' + encodeURIComponent(profileName);
        qrTargetText = deepLink;
        displayTitle = 'Clash / Mihomo 專屬導入';
        clientName = 'Clash';
      } else if (clientType === 'surge') {
        deepLink = 'surge:///install-config?url=' + encodeURIComponent(cleanHttpUrl);
        qrTargetText = cleanHttpUrl;
        displayTitle = 'Surge 5 專屬導入';
        clientName = 'Surge';
      } else if (clientType === 'quanx') {
        deepLink = 'quantumult-x:///add-resource?remote-resource=' + encodeURIComponent(JSON.stringify({ server_remote: [cleanHttpUrl + ', tag=' + profileName] }));
        qrTargetText = cleanHttpUrl;
        displayTitle = 'Quantumult X 專屬導入';
        clientName = 'Quantumult X';
      } else if (clientType === 'loon') {
        deepLink = 'loon://import?type=config&url=' + encodeURIComponent(cleanHttpUrl);
        qrTargetText = cleanHttpUrl;
        displayTitle = 'Loon 專屬導入';
        clientName = 'Loon';
      } else if (clientType === 'shadowrocket') {
        deepLink = 'shadowrocket://add/sub://' + utf8ToBase64Client(cleanHttpUrl) + '?remark=' + encodeURIComponent(profileName);
        qrTargetText = cleanHttpUrl + '#' + encodeURIComponent(profileName);
        displayTitle = 'Shadowrocket 專屬導入';
        clientName = 'Shadowrocket';
      }

      var win = window.open('', '_blank', 'width=460,height=640');
      if (!win) return showToast('請允許瀏覽器開啟彈出視窗', false);

      var qrHtml = '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + escapeHtml(displayTitle) + '</title>' +
        '<meta name="viewport" content="width=device-width, initial-scale=1.0">' +
        '<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"><\\/script>' +
        '<style>' +
          '* { box-sizing: border-box; margin: 0; padding: 0; }' +
          'body { background: radial-gradient(ellipse at 50% 0%, #0d1633 0%, #040711 75%); color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; text-align: center; position: relative; overflow: hidden; }' +
          'body::before, body::after { content: ""; position: fixed; border-radius: 50%; filter: blur(80px); pointer-events: none; z-index: -1; }' +
          'body::before { width: 320px; height: 320px; top: -80px; left: -60px; background: rgba(59, 130, 246, 0.35); }' +
          'body::after { width: 320px; height: 320px; bottom: -80px; right: -60px; background: rgba(6, 182, 212, 0.25); }' +
          '.glass-card { background: linear-gradient(145deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0.03) 100%); backdrop-filter: blur(24px) saturate(180%); -webkit-backdrop-filter: blur(24px) saturate(180%); border: 1px solid rgba(255,255,255,0.16); border-radius: 24px; padding: 28px 24px; width: 100%; max-width: 340px; box-shadow: 0 24px 48px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.24); display: flex; flex-direction: column; align-items: center; }' +
          'h2 { font-size: 1.15rem; margin-bottom: 6px; font-weight: 700; }' +
          'p { color: #94a3b8; font-size: 0.84rem; margin-bottom: 20px; }' +
          '.qr-frame { background: #ffffff; padding: 14px; border-radius: 16px; box-shadow: 0 12px 30px rgba(0,0,0,0.38); margin-bottom: 22px; }' +
          '#qrcode img { display: block; }' +
          '.btn { display: inline-flex; align-items: center; justify-content: center; background: linear-gradient(135deg, rgba(59,130,246,0.92), rgba(37,99,235,0.88)); color: white; border: 1px solid rgba(255,255,255,0.25); padding: 12px 20px; border-radius: 14px; font-weight: 600; text-decoration: none; cursor: pointer; width: 100%; font-size: 0.95rem; margin-bottom: 10px; box-shadow: 0 8px 22px rgba(37,99,235,0.4), inset 0 1px 0 rgba(255,255,255,0.35); transition: transform 0.2s; }' +
          '.btn:hover { transform: translateY(-1px); }' +
          '.btn-ghost { background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.14); color: #cbd5e1; box-shadow: inset 0 1px 0 rgba(255,255,255,0.14); margin-bottom: 0; }' +
          '.btn-ghost:hover { background: rgba(255,255,255,0.14); color: #ffffff; }' +
        '</style>' +
        '</head><body>' +
        '<div class="glass-card">' +
          '<h2>' + escapeHtml(displayTitle) + '</h2>' +
          '<p>使用手機相機或對應客戶端掃描二維碼</p>' +
          '<div class="qr-frame"><div id="qrcode"></div></div>' +
          '<a href="' + escapeHtml(deepLink) + '" class="btn">🚀 一鍵打開並導入 ' + escapeHtml(clientName) + '</a>' +
          '<button onclick="window.close()" class="btn btn-ghost">關閉視窗</button>' +
        '</div>' +
        '<script>' +
          'new QRCode(document.getElementById("qrcode"), {' +
            'text: ' + JSON.stringify(qrTargetText) + ',' +
            'width: 210,' +
            'height: 210,' +
            'correctLevel: QRCode.CorrectLevel.M' +
          '});' +
        '<\\/script>' +
        '</body></html>';

      win.document.open();
      win.document.write(qrHtml);
      win.document.close();
    }

    function parseVlessNodes() {
      var raw = document.getElementById('urlInput').value.trim();
      if (!raw) return showToast('請先在最上方輸入框貼入節點內容', false);

      showToast('正在解析 VLESS / VMess 節點...');
      fetch('/api/parse-argo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw })
      }).then(function(res) {
        if (!res.ok) throw new Error('解析請求失敗');
        return res.json();
      }).then(function(nodes) {
        if (!nodes || nodes.length === 0) {
          return showToast('未找到可轉換的 VLESS / VMess 節點', false);
        }
        parsedArgoNodesCache = nodes;
        var listEl = document.getElementById('vlessCheckboxList');
        var html = '';
        for (var i = 0; i < nodes.length; i++) {
          var n = nodes[i];
          html += '<label style="display: flex; align-items: center; gap: 8px; font-size: 0.85rem; cursor: pointer;">' +
            '<input type="checkbox" name="argoNodeIdx" value="' + n.index + '" data-port="' + escapeHtml(n.port) + '" ' + (i === 0 ? 'checked' : '') + ' onchange="updateArgoPort(this)">' +
            '<span>' + escapeHtml(n.name) + ' (' + escapeHtml(n.server) + ':' + escapeHtml(n.port) + ', ' + escapeHtml(n.type) + ')</span>' +
          '</label>';
        }
        listEl.innerHTML = html;
        document.getElementById('argoLocalPort').value = nodes[0].port || '8080';
        document.getElementById('vlessSelectorWrapper').style.display = 'block';
        showToast('成功解析 ' + nodes.length + ' 個相容節點！');
      }).catch(function(e) {
        showToast('解析失敗: ' + e.message, false);
      });
    }

    function updateArgoPort(checkbox) {
      if (checkbox.checked && checkbox.dataset.port) {
        document.getElementById('argoLocalPort').value = checkbox.dataset.port;
      }
    }

    function generateArgo() {
      var raw = document.getElementById('urlInput').value.trim();
      var checkedBoxes = document.querySelectorAll('input[name="argoNodeIdx"]:checked');
      var indices = [];
      checkedBoxes.forEach(function(box) {
        indices.push(parseInt(box.value, 10));
      });

      if (indices.length === 0) return showToast('請至少勾選一個欲轉換的節點', false);

      var port = document.getElementById('argoLocalPort').value.trim() || '8080';
      var cleanIp = document.getElementById('argoCleanIp').value.trim();
      var token = document.getElementById('argoTunnelToken').value.trim();
      var domain = document.getElementById('argoCustomDomain').value.trim();

      if (token && !domain) {
        return showToast('使用固定隧道模式時，必須填寫自訂綁定域名', false);
      }

      showToast('正在生成 Argo 腳本與配置...');
      fetch('/api/argo-generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: raw,
          indices: indices,
          port: port,
          cleanIp: cleanIp,
          token: token,
          domain: domain
        })
      }).then(function(res) {
        if (!res.ok) throw new Error('生成失敗');
        return res.json();
      }).then(function(data) {
        var host = window.location.origin;
        var curlCmd = 'curl -sSL ' + host + '/argo/sh/' + data.scriptId + ' | bash';
        document.getElementById('argoCurlCmd').value = curlCmd;

        var links = (data.argoNodes || []).map(function(item) { return item.link; });
        document.getElementById('argoBase64Sub').value = links.join('\\n');

        document.getElementById('argoResults').classList.add('show');
        showToast('Argo 腳本與節點已成功生成！');
      }).catch(function(e) {
        showToast('生成失敗: ' + e.message, false);
      });
    }

    window.addEventListener('DOMContentLoaded', function() {
      loadFavs(false);
    });

    document.addEventListener('visibilitychange', function() {
      if (!document.hidden && !isFavLocked && !isLogsUnconfigured) {
        if (Date.now() - lastLogsFetchAt > 60000) {
          loadLogs();
        }
      }
    });
`;

````

## File: src/parsers/index.ts
````ts
// src/parsers/index.ts
import { ProxyNode } from '../types';
import { parseMasqueConfigs, parseMasqueUri } from './masque';
import { parseWireGuardConf, parseWireGuard, parseShadowrocketWireGuard } from './wireguard';
import { parseClashYaml } from './clash-yaml';
import {
  parseShadowsocks,
  parseVless,
  parseHysteria2,
  parseTuic,
  parseAnytls,
  parseVmess,
  parseTrojan
} from './uri';

export { parseMasqueConfigs, parseClashYaml };

export async function parseContent(content: string): Promise<ProxyNode[]> {
  let plainText = content.replace(/^\uFEFF/, '').trim();

  if (/\[Interface\]/i.test(plainText) && /\[Peer\]/i.test(plainText)) {
    const wgNodes = parseWireGuardConf(plainText);
    if (wgNodes.length > 0) return wgNodes;
  }

  if (/["']private_key["']/i.test(plainText) && (plainText.includes('{') || plainText.includes('['))) {
    const masqueNodes = parseMasqueConfigs(plainText);
    if (masqueNodes.length > 0) return masqueNodes;
  }

  if (/(^|\n)\s*proxies\s*:/i.test(plainText)) {
    const clashNodes = parseClashYaml(plainText);
    if (clashNodes.length > 0) return clashNodes;
  }

  const protocols = [
    'ss://', 'vmess://', 'vless://', 'trojan://', 'tuic://',
    'hysteria2://', 'hy2://', 'anytls://', 'wireguard://', 'warp://', 'masque://'
  ];

  const nonCommentLines = plainText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  const isPlainText = nonCommentLines.some(
    l => protocols.some(p => l.startsWith(p)) || (l.includes('=') && l.includes('wireguard'))
  );

  if (!isPlainText) {
    try {
      let b64 = plainText.replace(/[\s\r\n]+/g, '').replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4 > 0) b64 += '=';

      const binaryStr = atob(b64);
      const bytes = new Uint8Array(binaryStr.length);
      for (let i = 0; i < binaryStr.length; i++) {
        bytes[i] = binaryStr.charCodeAt(i);
      }
      const decoded = new TextDecoder('utf-8').decode(bytes);

      if (/\[Interface\]/i.test(decoded) && /\[Peer\]/i.test(decoded)) {
        const wgNodes = parseWireGuardConf(decoded);
        if (wgNodes.length > 0) return wgNodes;
      }

      if (/["']private_key["']/i.test(decoded) && (decoded.includes('{') || decoded.includes('['))) {
        const masqueNodes = parseMasqueConfigs(decoded);
        if (masqueNodes.length > 0) return masqueNodes;
      }

      if (/(^|\n)\s*proxies\s*:/i.test(decoded)) {
        const clashNodes = parseClashYaml(decoded);
        if (clashNodes.length > 0) return clashNodes;
      }

      if (decoded && (protocols.some(p => decoded.includes(p)) || decoded.includes('wireguard'))) {
        plainText = decoded.replace(/^\uFEFF/, '').trim();
      } else {
        throw new Error('Base64 解碼成功，但內容並非有效的代理節點。');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(`Base64 暴力解碼失敗: ${msg}`);
    }
  }

  const lines = plainText.split(/\r?\n/);
  const nodes: ProxyNode[] = [];

  // 逐行容錯隔離：單一異常節點絕不影響同一份訂閱中其餘正常節點之解析
  for (const line of lines) {
    const l = line.replace(
      /^[\s\uFEFF\xA0\u200B\u200C\u200D\u200E\u200F]+|[\s\uFEFF\xA0\u200B\u200C\u200D\u200E\u200F]+$/g,
      ''
    );
    if (!l || l.startsWith('#') || l.startsWith('//')) continue;

    try {
      if (l.startsWith('ss://')) {
        nodes.push(parseShadowsocks(l));
      } else if (l.startsWith('vless://')) {
        nodes.push(parseVless(l));
      } else if (l.startsWith('hysteria2://') || l.startsWith('hy2://')) {
        nodes.push(parseHysteria2(l));
      } else if (l.startsWith('vmess://')) {
        nodes.push(parseVmess(l));
      } else if (l.startsWith('tuic://')) {
        nodes.push(parseTuic(l));
      } else if (l.startsWith('anytls://')) {
        nodes.push(parseAnytls(l));
      } else if (l.startsWith('trojan://')) {
        nodes.push(parseTrojan(l));
      } else if (l.startsWith('wireguard://') || l.startsWith('warp://')) {
        nodes.push(parseWireGuard(l));
      } else if (l.startsWith('masque://')) {
        nodes.push(parseMasqueUri(l));
      } else if (l.includes('=') && l.includes('wireguard')) {
        nodes.push(parseShadowrocketWireGuard(l));
      }
    } catch {}
  }

  if (nodes.length === 0) {
    throw new Error('資料獲取成功，但未能成功配對到任何支援的節點格式。');
  }

  return nodes;
}

````

## File: src/parsers/uri.ts
````ts
// src/parsers/uri.ts
import { ProxyNode } from '../types';
import { safeBase64Decode, tryDecodeURIComponent } from '../utils';
import { parseProxyUri, parsePluginParams, parseEchInfo } from './common';

function stripEarlyDataParam(rawPath: string): string {
  if (!rawPath) return '/';
  const cleaned = rawPath
    .replace(/([?&])ed=[0-9]+(&?)/g, (_, sep: string, trailing: string) => {
      if (sep === '?' && trailing) return '?';
      return trailing ? '&' : '';
    })
    .replace(/\?$/, '');
  return cleaned || '/';
}

export function parseShadowsocks(urlStr: string): ProxyNode {
  let raw = urlStr.replace(/^ss:\/\//i, '');
  const hashIndex = raw.indexOf('#');
  let name = 'Shadowsocks';
  if (hashIndex !== -1) {
    name = tryDecodeURIComponent(raw.substring(hashIndex + 1));
    raw = raw.substring(0, hashIndex);
  }

  let queryPart = '';
  const queryIndex = raw.indexOf('?');
  if (queryIndex !== -1) {
    queryPart = raw.substring(queryIndex + 1);
    raw = raw.substring(0, queryIndex);
  }
  raw = raw.replace(/\/+$/, '');

  const queryParams = new URLSearchParams(queryPart);
  const getParam = (key: string): string => {
    for (const [k, v] of queryParams.entries()) {
      if (k.toLowerCase() === key.toLowerCase()) return v;
    }
    return '';
  };

  let method = '';
  let password = '';
  let server = '';
  let portStr = '';

  if (raw.includes('@')) {
    const parts = raw.split('@');
    const serverPart = parts[parts.length - 1];
    const userPart = parts.slice(0, parts.length - 1).join('@');
    const lastColonIndex = serverPart.lastIndexOf(':');
    if (lastColonIndex === -1) throw new Error('[Shadowsocks] 連接埠格式無效');
    server = serverPart.substring(0, lastColonIndex);
    portStr = serverPart.substring(lastColonIndex + 1);
    if (server.startsWith('[') && server.endsWith(']')) server = server.slice(1, -1);

    const decoded = safeBase64Decode(userPart);
    if (decoded && decoded.includes(':')) {
      const firstColon = decoded.indexOf(':');
      method = decoded.slice(0, firstColon);
      password = decoded.slice(firstColon + 1);
    } else {
      const firstColon = userPart.indexOf(':');
      method = firstColon !== -1 ? tryDecodeURIComponent(userPart.slice(0, firstColon)) : userPart;
      password = firstColon !== -1 ? tryDecodeURIComponent(userPart.slice(firstColon + 1)) : '';
    }
  } else {
    const decoded = safeBase64Decode(raw);
    if (!decoded) throw new Error('[Shadowsocks] Base64 解碼失敗');
    const atIndex = decoded.lastIndexOf('@');
    if (atIndex === -1) throw new Error('[Shadowsocks] 缺少 @ 分隔符號');
    const userPart = decoded.substring(0, atIndex);
    const serverPart = decoded.substring(atIndex + 1);
    const lastColonIndex = serverPart.lastIndexOf(':');
    if (lastColonIndex === -1) throw new Error('[Shadowsocks] 缺少連接埠');
    server = serverPart.substring(0, lastColonIndex);
    portStr = serverPart.substring(lastColonIndex + 1);
    if (server.startsWith('[') && server.endsWith(']')) server = server.slice(1, -1);
    const firstColonIndex = userPart.indexOf(':');
    if (firstColonIndex === -1) throw new Error('[Shadowsocks] 缺少加密方式');
    method = userPart.substring(0, firstColonIndex);
    password = userPart.substring(firstColonIndex + 1);
  }

  if (!server) throw new Error('[Shadowsocks] 缺少伺服器地址');
  if (!portStr) throw new Error('[Shadowsocks] 缺少連接埠');
  if (!method) throw new Error('[Shadowsocks] 缺少 cipher (加密方式)');
  if (!password) throw new Error('[Shadowsocks] 缺少 password (密碼)');
  const port = parseInt(portStr, 10);
  if (isNaN(port)) throw new Error('[Shadowsocks] 連接埠非有效數字');

  const pluginStr = getParam('plugin');
  const security = getParam('security');
  const sni = getParam('sni') || getParam('host') || server;
  const alpnStr = getParam('alpn');
  const fp = getParam('fp') || 'chrome';
  const echInfo = parseEchInfo(getParam('ech'));

  const isTls = Boolean(
    security === 'tls' || pluginStr.includes('obfs=tls') || (alpnStr && alpnStr.length > 0) || echInfo.enabled
  );
  const alpn = alpnStr ? alpnStr.split(',') : undefined;
  const isSs2022 = method.toLowerCase().includes('2022');

  const node: ProxyNode = {
    type: 'shadowsocks',
    name,
    server,
    port,
    cipher: method,
    password,
    udp: true,
    tls: isTls,
    sni,
    alpn,
    fingerprint: fp,
    ech: echInfo.enabled,
    echQueryServerName: echInfo.domain,
    echDoh: echInfo.doh
  };

  const sb: Record<string, unknown> = {
    tag: name,
    type: 'shadowsocks',
    server: node.server,
    server_port: node.port,
    method: node.cipher,
    password: node.password
  };
  if (isSs2022) {
    sb.udp_over_tcp = true;
  }
  if (isTls) {
    const tlsObj: Record<string, unknown> = {
      enabled: true,
      server_name: sni,
      utls: { enabled: true, fingerprint: fp }
    };
    if (alpn) tlsObj.alpn = alpn;
    if (echInfo.enabled) {
      const echObj: Record<string, unknown> = { enabled: true };
      if (echInfo.domain) echObj.query_server_name = echInfo.domain;
      tlsObj.ech = echObj;
    }
    sb.tls = tlsObj;
  }
  node.singboxObj = sb;

  const cl: Record<string, unknown> = {
    name,
    type: 'ss',
    server: node.server,
    port: node.port,
    cipher: node.cipher,
    password: node.password,
    udp: true,
    plugin: pluginStr ? pluginStr.split(';')[0] : undefined,
    'plugin-opts': pluginStr ? parsePluginParams(pluginStr.split(';').slice(1).join(';')) : undefined
  };
  if (isTls) {
    cl.smux = { enabled: true };
  }
  if (node.ech) {
    const echOpts: Record<string, unknown> = { enable: true };
    if (node.echQueryServerName) echOpts['query-server-name'] = node.echQueryServerName;
    cl['ech-opts'] = echOpts;
  }
  node.clashObj = cl;

  return node;
}

export function parseVless(urlStr: string): ProxyNode {
  const parsed = parseProxyUri(urlStr, 443);
  if (!parsed) throw new Error('[VLESS] URI 格式無效，無法解析');

  const params = parsed.params;
  const name = parsed.hash || 'VLESS';

  if (!parsed.username) throw new Error(`[VLESS] 節點 [${name}] 缺少必要欄位: uuid`);
  if (!parsed.hostname) throw new Error(`[VLESS] 節點 [${name}] 缺少必要欄位: server (伺服器地址)`);

  let rawPath = params.get('path') || '';
  const explicitNet = (params.get('type') || params.get('net') || params.get('network') || params.get('transport') || '').toLowerCase();
  let netType = explicitNet;
  if (!netType) {
    if (rawPath || params.has('ed') || params.has('host')) {
      netType = 'ws';
    } else {
      netType = 'tcp';
    }
  }

  if (netType === 'ws' && !rawPath) rawPath = '/';
  if (rawPath && !rawPath.startsWith('/')) rawPath = '/' + rawPath;

  let earlyDataLength: number | undefined = undefined;
  const edMatch = rawPath.match(/[?&]ed=([0-9]+)/) || (params.get('ed') ? [null, params.get('ed')] : null);
  if (edMatch && edMatch[1]) {
    const parsedEd = parseInt(edMatch[1], 10);
    if (!isNaN(parsedEd) && parsedEd > 0) {
      earlyDataLength = parsedEd;
    }
  }

  const cleanPath = stripEarlyDataParam(rawPath);
  const isXhttp = netType === 'xhttp' || netType === 'splithttp';
  const isGrpc = netType === 'grpc';
  const grpcServiceName = isGrpc ? params.get('serviceName') || '' : undefined;
  const echInfo = parseEchInfo(params.get('ech'));

  const security =
    params.get('security') ||
    (params.get('tls') === '1' || params.get('tls') === 'tls' || echInfo.enabled ? 'tls' : parsed.port === 443 ? 'tls' : 'none');
  const isTls = security === 'tls' || security === 'reality' || echInfo.enabled;
  const hostHeader = params.get('host') || params.get('sni') || parsed.hostname;
  const sniHost = params.get('sni') || params.get('host') || parsed.hostname;
  const customAlpn = params.get('alpn') ? params.get('alpn')!.split(',') : undefined;

  const node: ProxyNode = {
    type: 'vless',
    name,
    server: parsed.hostname,
    port: parsed.port,
    uuid: parsed.username,
    tls: isTls,
    flow: params.get('flow') || undefined,
    network: netType,
    earlyDataLength,
    grpcServiceName,
    sni: sniHost,
    alpn: customAlpn,
    fingerprint: params.get('fp') || 'chrome',
    skipCertVerify: params.get('allowInsecure') === '1' || params.get('insecure') === '1',
    ech: echInfo.enabled,
    echQueryServerName: echInfo.domain,
    echDoh: echInfo.doh
  };

  if (security === 'reality') {
    const pbk = params.get('pbk') || '';
    const sid = params.get('sid') || '';
    const spx = params.get('spx') || params.get('spider-x') || params.get('spiderX') || '';
    const mlkemParam = params.get('support-x25519mlkem768') || params.get('mlkem768') || params.get('pqc');
    const supportMlkem = mlkemParam !== null ? mlkemParam !== '0' && mlkemParam !== 'false' : true;

    node.reality = {
      publicKey: pbk,
      shortId: sid,
      spiderX: spx || undefined,
      supportX25519Mlkem768: supportMlkem
    };
    if (!node.reality.publicKey) throw new Error(`[VLESS] Reality 節點 [${name}] 缺少 pbk (公鑰)`);
    if (!node.sni) node.sni = node.server;
  }

  if (node.network === 'ws') {
    node.wsPath = cleanPath;
    node.wsHeaders = { Host: hostHeader };
  }

  if (isXhttp) {
    node.xhttpPath = cleanPath;
    node.xhttpHost = hostHeader;
    node.xhttpMode = params.get('mode') || 'auto';
  }

  const sb: Record<string, unknown> = {
    tag: name,
    type: 'vless',
    server: node.server,
    server_port: node.port,
    uuid: node.uuid,
    packet_encoding: 'xudp'
  };

  if (node.tls) {
    const tlsObj: Record<string, unknown> = {
      enabled: true,
      server_name: node.sni || node.server,
      insecure: node.skipCertVerify,
      utls: { enabled: true, fingerprint: node.fingerprint }
    };
    if (node.alpn) tlsObj.alpn = node.alpn;
    if (node.ech) {
      const echObj: Record<string, unknown> = { enabled: true };
      if (node.echQueryServerName) {
        echObj.query_server_name = node.echQueryServerName;
      }
      tlsObj.ech = echObj;
    }
    if (node.reality) {
      tlsObj.reality = { enabled: true, public_key: node.reality.publicKey, short_id: node.reality.shortId };
    }
    sb.tls = tlsObj;
  }

  if (node.flow) sb.flow = node.flow;

  if (node.network === 'ws') {
    const wsTransport: Record<string, unknown> = {
      type: 'ws',
      path: cleanPath,
      headers: node.wsHeaders
    };
    if (earlyDataLength) {
      wsTransport.max_early_data = earlyDataLength;
      wsTransport.early_data_header_name = 'Sec-WebSocket-Protocol';
    }
    sb.transport = wsTransport;
  } else if (isXhttp) {
    sb.transport = {
      type: 'splithttp',
      path: cleanPath,
      headers: { Host: node.xhttpHost },
      mode: node.xhttpMode
    };
  } else if (isGrpc) {
    sb.transport = {
      type: 'grpc',
      service_name: grpcServiceName || ''
    };
  }
  node.singboxObj = sb;

  const cl: Record<string, unknown> = {
    name,
    type: 'vless',
    server: node.server,
    port: node.port,
    uuid: node.uuid,
    udp: true,
    tls: node.tls,
    servername: node.sni || node.server,
    'skip-cert-verify': node.skipCertVerify,
    'client-fingerprint': node.fingerprint
  };

  if (node.alpn) cl.alpn = node.alpn;
  if (node.ech) {
    const echOpts: Record<string, unknown> = { enable: true };
    if (node.echQueryServerName) echOpts['query-server-name'] = node.echQueryServerName;
    cl['ech-opts'] = echOpts;
  }
  if (node.flow) cl.flow = node.flow;
  if (node.reality) {
    cl.reality = true;
    const realityOpts: Record<string, unknown> = {
      'public-key': node.reality.publicKey,
      'short-id': node.reality.shortId,
      'support-x25519mlkem768': node.reality.supportX25519Mlkem768 !== false
    };
    if (node.reality.spiderX) {
      realityOpts['spider-x'] = node.reality.spiderX;
    }
    cl['reality-opts'] = realityOpts;
  }

  if (node.network === 'ws') {
    cl.network = 'ws';
    cl['ws-opts'] = {
      path: cleanPath,
      headers: node.wsHeaders,
      'max-early-data': earlyDataLength,
      'early-data-header-name': earlyDataLength ? 'Sec-WebSocket-Protocol' : undefined
    };
  } else if (isXhttp) {
    cl.network = 'xhttp';
    cl['xhttp-opts'] = { path: cleanPath, host: node.xhttpHost, mode: node.xhttpMode };
  } else if (isGrpc) {
    cl.network = 'grpc';
    cl['grpc-opts'] = { 'grpc-service-name': grpcServiceName || '' };
  }
  node.clashObj = cl;

  return node;
}

export function parseHysteria2(urlStr: string): ProxyNode {
  const parsed = parseProxyUri(urlStr, 443);
  if (!parsed) throw new Error('[Hysteria2] URI 格式無效');

  const params = parsed.params;
  const name = parsed.hash || 'Hy2';

  if (!parsed.username) throw new Error(`[Hysteria2] 節點 [${name}] 缺少密碼 (auth)`);
  if (!parsed.hostname) throw new Error(`[Hysteria2] 節點 [${name}] 缺少伺服器地址`);

  const node: ProxyNode = {
    type: 'hysteria2',
    name,
    server: parsed.hostname,
    port: parsed.port,
    password: parsed.username,
    tls: true,
    sni: params.get('sni') || parsed.hostname,
    skipCertVerify: params.get('insecure') === '1' || params.get('allowInsecure') === '1',
    obfs: params.get('obfs') || undefined,
    obfsPassword: params.get('obfs-password') || undefined
  };

  const sb: Record<string, unknown> = {
    tag: name,
    type: 'hysteria2',
    server: node.server,
    server_port: node.port,
    password: node.password,
    tls: { enabled: true, server_name: node.sni, insecure: node.skipCertVerify }
  };
  if (node.obfs) {
    sb.obfs = { type: node.obfs, password: node.obfsPassword };
  }
  node.singboxObj = sb;

  const cl: Record<string, unknown> = {
    name,
    type: 'hysteria2',
    server: node.server,
    port: node.port,
    password: node.password,
    sni: node.sni,
    'skip-cert-verify': node.skipCertVerify
  };
  if (node.obfs) {
    cl.obfs = node.obfs;
    cl['obfs-password'] = node.obfsPassword;
  }
  node.clashObj = cl;

  return node;
}

export function parseTuic(urlStr: string): ProxyNode {
  const parsed = parseProxyUri(urlStr, 443);
  if (!parsed) throw new Error('[TUIC] URI 格式無效');

  const params = parsed.params;
  const name = parsed.hash || 'TUIC';

  if (!parsed.username) throw new Error(`[TUIC] 節點 [${name}] 缺少 uuid`);
  if (!parsed.hostname) throw new Error(`[TUIC] 節點 [${name}] 缺少伺服器地址`);

  const congestion_control = params.get('congestion_control') || params.get('cca') || params.get('cc') || 'bbr';
  const udp_relay_mode = params.get('udp_relay_mode') || 'native';
  const alpnStr = params.get('alpn');
  const skipCertVerify = params.get('allow_insecure') === '1' || params.get('insecure') === '1';

  const node: ProxyNode = {
    type: 'tuic',
    name,
    server: parsed.hostname,
    port: parsed.port,
    uuid: parsed.username,
    password: parsed.password || '',
    tls: true,
    sni: params.get('sni') || parsed.hostname,
    alpn: alpnStr ? alpnStr.split(',') : ['h3'],
    skipCertVerify,
    congestion_control,
    udp_relay_mode
  };

  node.singboxObj = {
    tag: name,
    type: 'tuic',
    server: node.server,
    server_port: node.port,
    uuid: node.uuid,
    password: node.password,
    congestion_control: node.congestion_control,
    udp_relay_mode: node.udp_relay_mode,
    tls: { enabled: true, server_name: node.sni, alpn: node.alpn, insecure: node.skipCertVerify }
  };

  node.clashObj = {
    name,
    type: 'tuic',
    server: node.server,
    port: node.port,
    uuid: node.uuid,
    password: node.password,
    sni: node.sni,
    alpn: node.alpn,
    'skip-cert-verify': node.skipCertVerify,
    'congestion-controller': node.congestion_control,
    'udp-relay-mode': node.udp_relay_mode
  };

  return node;
}

export function parseAnytls(urlStr: string): ProxyNode {
  const parsed = parseProxyUri(urlStr, 443);
  if (!parsed) throw new Error('[AnyTLS] URI 格式無效');

  const params = parsed.params;
  const name = parsed.hash || 'AnyTLS';
  const uuid = parsed.username;
  if (!uuid) throw new Error(`[AnyTLS] 節點 [${name}] 缺少密碼 / UUID`);
  if (!parsed.hostname) throw new Error(`[AnyTLS] 節點 [${name}] 缺少伺服器地址`);

  const skipCertVerify = params.get('allowInsecure') === '1' || params.get('insecure') === '1';
  const alpnStr = params.get('alpn');

  const node: ProxyNode = {
    type: 'anytls',
    name,
    server: parsed.hostname,
    port: parsed.port,
    uuid,
    password: uuid,
    tls: true,
    sni: params.get('sni') || parsed.hostname,
    fingerprint: params.get('fp') || 'chrome',
    skipCertVerify,
    alpn: alpnStr ? alpnStr.split(',') : undefined
  };

  node.singboxObj = {
    tag: name,
    type: 'anytls',
    server: node.server,
    server_port: node.port,
    password: node.password,
    tls: {
      enabled: true,
      server_name: node.sni,
      insecure: node.skipCertVerify,
      utls: { enabled: true, fingerprint: node.fingerprint }
    }
  };
  if (node.alpn) (node.singboxObj.tls as Record<string, unknown>).alpn = node.alpn;

  node.clashObj = {
    name,
    type: 'anytls',
    server: node.server,
    port: node.port,
    password: node.password,
    sni: node.sni,
    'skip-cert-verify': node.skipCertVerify,
    'client-fingerprint': node.fingerprint,
    udp: true
  };
  if (node.alpn) node.clashObj.alpn = node.alpn;

  return node;
}

interface RawVmessJson {
  ps?: string;
  add?: string;
  port?: string | number;
  id?: string;
  aid?: string | number;
  scy?: string;
  net?: string;
  path?: string;
  host?: string;
  tls?: string;
  sni?: string;
}

export function parseVmess(vmessUrl: string): ProxyNode {
  let b64 = vmessUrl.replace(/^vmess:\/\//i, '');
  let hashName = '';
  const hashIndex = b64.indexOf('#');
  if (hashIndex !== -1) {
    hashName = tryDecodeURIComponent(b64.substring(hashIndex + 1));
    b64 = b64.substring(0, hashIndex);
  }

  const jsonStr = safeBase64Decode(b64);
  if (!jsonStr) throw new Error('[VMess] Base64 解碼失敗');

  const config = JSON.parse(jsonStr) as RawVmessJson;
  const name = config.ps || hashName || 'VMess';
  if (!config.add) throw new Error(`[VMess] 節點 [${name}] 缺少伺服器地址 (add)`);
  if (!config.id) throw new Error(`[VMess] 節點 [${name}] 缺少 UUID (id)`);

  let rawPath = config.path || '';
  const explicitNet = (config.net || '').toLowerCase();
  let netType = explicitNet;
  if (!netType) {
    netType = rawPath ? 'ws' : 'tcp';
  }

  if (netType === 'ws' && !rawPath) rawPath = '/';
  if (rawPath && !rawPath.startsWith('/')) rawPath = '/' + rawPath;

  let earlyDataLength: number | undefined = undefined;
  const edMatch = rawPath.match(/[?&]ed=([0-9]+)/);
  if (edMatch && edMatch[1]) {
    const parsedEd = parseInt(edMatch[1], 10);
    if (!isNaN(parsedEd) && parsedEd > 0) {
      earlyDataLength = parsedEd;
    }
  }
  const cleanPath = stripEarlyDataParam(rawPath);

  const isTls = config.tls === 'tls';
  const cipher = config.scy || 'auto';

  const node: ProxyNode = {
    type: 'vmess',
    name,
    server: config.add,
    port: parseInt(String(config.port || ''), 10) || (isTls ? 443 : 80),
    uuid: config.id,
    cipher,
    tls: isTls,
    sni: config.sni || config.host,
    network: netType,
    wsPath: netType === 'ws' ? cleanPath : undefined,
    wsHeaders: config.host ? { Host: config.host } : undefined,
    earlyDataLength,
    skipCertVerify: true
  };

  const sb: Record<string, unknown> = {
    tag: name,
    type: 'vmess',
    server: node.server,
    server_port: node.port,
    uuid: node.uuid,
    security: cipher,
    packet_encoding: 'xudp'
  };

  if (node.tls) {
    sb.tls = {
      enabled: true,
      server_name: node.sni || node.server,
      insecure: true
    };
  }
  if (node.network === 'ws') {
    const wsTransport: Record<string, unknown> = { type: 'ws', path: cleanPath, headers: node.wsHeaders };
    if (earlyDataLength) {
      wsTransport.max_early_data = earlyDataLength;
      wsTransport.early_data_header_name = 'Sec-WebSocket-Protocol';
    }
    sb.transport = wsTransport;
  }
  node.singboxObj = sb;

  const cl: Record<string, unknown> = {
    name,
    type: 'vmess',
    server: node.server,
    port: node.port,
    uuid: node.uuid,
    alterId: parseInt(String(config.aid || 0), 10) || 0,
    cipher,
    udp: true,
    tls: node.tls,
    servername: node.sni || config.host || node.server,
    network: node.network
  };
  if (node.network === 'ws') {
    cl['ws-opts'] = {
      path: cleanPath,
      headers: node.wsHeaders,
      'max-early-data': earlyDataLength,
      'early-data-header-name': earlyDataLength ? 'Sec-WebSocket-Protocol' : undefined
    };
  }
  node.clashObj = cl;

  return node;
}

export function parseTrojan(urlStr: string): ProxyNode {
  const parsed = parseProxyUri(urlStr, 443);
  if (!parsed) throw new Error('[Trojan] URI 格式無效');

  const params = parsed.params;
  const name = parsed.hash || 'Trojan';
  if (!parsed.username) throw new Error(`[Trojan] 節點 [${name}] 缺少密碼`);
  if (!parsed.hostname) throw new Error(`[Trojan] 節點 [${name}] 缺少伺服器地址`);

  const echInfo = parseEchInfo(params.get('ech'));

  const node: ProxyNode = {
    type: 'trojan',
    name,
    server: parsed.hostname,
    port: parsed.port,
    password: parsed.username,
    tls: true,
    sni: params.get('sni') || params.get('peer') || parsed.hostname,
    skipCertVerify: params.get('allowInsecure') === '1' || params.get('insecure') === '1',
    ech: echInfo.enabled,
    echQueryServerName: echInfo.domain,
    echDoh: echInfo.doh
  };

  const tlsObj: Record<string, unknown> = {
    enabled: true,
    server_name: node.sni,
    insecure: node.skipCertVerify
  };
  if (node.ech) {
    const echObj: Record<string, unknown> = { enabled: true };
    if (node.echQueryServerName) echObj.query_server_name = node.echQueryServerName;
    tlsObj.ech = echObj;
  }

  node.singboxObj = {
    tag: name,
    type: 'trojan',
    server: node.server,
    server_port: node.port,
    password: node.password,
    tls: tlsObj
  };

  const cl: Record<string, unknown> = {
    name,
    type: 'trojan',
    server: node.server,
    port: node.port,
    password: node.password,
    sni: node.sni,
    'skip-cert-verify': node.skipCertVerify,
    udp: true
  };
  if (node.ech) {
    const echOpts: Record<string, unknown> = { enable: true };
    if (node.echQueryServerName) echOpts['query-server-name'] = node.echQueryServerName;
    cl['ech-opts'] = echOpts;
  }
  node.clashObj = cl;

  return node;
}

````

## File: src/parsers/common.ts
````ts
// src/parsers/common.ts
import { tryDecodeURIComponent } from '../utils';

export interface ParsedUri {
  protocol: string;
  username: string;
  password?: string;
  hostname: string;
  port: number;
  params: URLSearchParams;
  hash: string;
}

export interface EchInfo {
  enabled: boolean;
  domain?: string;
  doh?: string;
}

export function parseProxyUri(urlStr: string, defaultPort = 443): ParsedUri | null {
  try {
    const trimmed = urlStr.trim();
    const match = trimmed.match(
      /^([a-zA-Z0-9_-]+):\/\/(?:([^:@/?#]+)(?::([^@/?#]*))?@)?(\[[a-fA-F0-9:]+\]|[^:/?#]+)(?::([0-9]+))?\/?(?:\?([^#]*))?(?:#(.*))?$/
    );
    if (!match) return null;

    const protocol = match[1].toLowerCase();
    const username = match[2] ? tryDecodeURIComponent(match[2]) : '';
    const password = match[3] ? tryDecodeURIComponent(match[3]) : undefined;
    let hostname = match[4];
    if (hostname.startsWith('[') && hostname.endsWith(']')) {
      hostname = hostname.slice(1, -1);
    }
    const port = match[5] ? parseInt(match[5], 10) : defaultPort;
    const query = match[6] || '';
    const hash = match[7] ? tryDecodeURIComponent(match[7]) : '';

    const params = new URLSearchParams(query);
    return { protocol, username, password, hostname, port, params, hash };
  } catch {
    return null;
  }
}

export function parsePluginParams(str: string): Record<string, string> {
  const params: Record<string, string> = {};
  str.split(';').forEach(p => {
    const eqIdx = p.indexOf('=');
    if (eqIdx !== -1) {
      const k = p.slice(0, eqIdx).trim();
      const v = p.slice(eqIdx + 1).trim();
      if (k && v) params[k] = v;
    }
  });
  return params;
}

export function isIpAddress(str: string): boolean {
  return /^(\d{1,3}\.){3}\d{1,3}$/.test(str) || str.includes(':');
}

// 嚴格依據輸入解析 ECH，並相容 URLSearchParams 將未編碼 + 轉為空白的情況
export function parseEchInfo(val: string | null | undefined): EchInfo {
  if (!val) return { enabled: false };
  const raw = val.trim();
  const clean = raw.toLowerCase();
  if (['0', 'false', 'off', 'none', 'no', ''].includes(clean)) {
    return { enabled: false };
  }

  // 1. 純開關 (例如: ech=1 或 ech=true)，網域與 DoH 均為 undefined
  if (clean === '1' || clean === 'true') {
    return { enabled: true };
  }

  // 還原 EdgeTunnel 等生成器未將分隔符 + 編碼為 %2B 時，被 URLSearchParams 轉成空白的情況
  const normalized = raw.replace(/\s+(?=https?:\/\/)/i, '+');

  // 2. 格式: domain+doh (例如: cloudflare-ech.com+https://example.com/custom-path)
  if (normalized.includes('+')) {
    const parts = normalized.split('+');
    const domainPart = parts[0]?.trim();
    const dohPart = parts.slice(1).join('+').trim();
    const validDoh = /^https?:\/\//i.test(dohPart) ? dohPart : undefined;
    const isSwitchToken = domainPart ? ['1', 'true'].includes(domainPart.toLowerCase()) : false;
    const validDomain =
      domainPart && !isSwitchToken && !isIpAddress(domainPart) && !/\s/.test(domainPart)
        ? domainPart
        : undefined;
    return {
      enabled: true,
      domain: validDomain,
      doh: validDoh
    };
  }

  // 3. 只有以 https:// 或 http:// 開頭，才認定為 DoH
  if (/^https?:\/\//i.test(normalized)) {
    return {
      enabled: true,
      doh: normalized
    };
  }

  // 4. 其餘普通字串且非 IP，視為使用者明確輸入的自訂 ECH 查詢網域名稱
  if (!isIpAddress(normalized) && !/\s/.test(normalized)) {
    return {
      enabled: true,
      domain: normalized
    };
  }

  return { enabled: true };
}

````

## File: src/parsers/clash-yaml.ts
````ts
// src/parsers/clash-yaml.ts
import yaml from 'js-yaml';
import { ProxyNode, WireGuardConfig } from '../types';
import { parseEchInfo } from './common';
import { RawMasqueConfig, buildMasqueNode } from './masque';

export function parseClashProxyItem(p: Record<string, unknown>, index: number): ProxyNode {
  const type = String(p.type || '').toLowerCase();
  const name = String(p.name || `Node-${index + 1}`).trim();
  const server = String(p.server || '').trim();
  const port = parseInt(String(p.port || 443), 10) || 443;

  if (type === 'masque') {
    return buildMasqueNode(p as RawMasqueConfig, index);
  }

  if (!server) throw new Error(`[Clash YAML] 第 ${index + 1} 個節點缺少 server (伺服器地址)`);

  // 1. VLESS
  if (type === 'vless') {
    const uuid = String(p.uuid || '').trim();
    if (!uuid) throw new Error(`[Clash YAML] VLESS 節點 [${name}] 缺少 uuid`);

    const tls = Boolean(p.tls);
    const sni = p.servername ? String(p.servername).trim() : p.sni ? String(p.sni) : server;
    const flow = p.flow ? String(p.flow).trim() : undefined;
    const network = p.network
      ? String(p.network).toLowerCase()
      : p['ws-opts']
        ? 'ws'
        : p['xhttp-opts']
          ? 'xhttp'
          : p['grpc-opts']
            ? 'grpc'
            : 'tcp';

    const wsOpts = p['ws-opts'] as Record<string, unknown> | undefined;
    const wsPath = wsOpts?.path ? String(wsOpts.path) : undefined;
    const wsHeaders = wsOpts?.headers as Record<string, string> | undefined;

    const xhttpOpts = (p['xhttp-opts'] || p['splithttp-opts']) as Record<string, unknown> | undefined;
    const xhttpPath = xhttpOpts?.path ? String(xhttpOpts.path) : undefined;
    const xhttpHost = xhttpOpts?.host ? String(xhttpOpts.host) : undefined;
    const xhttpMode = xhttpOpts?.mode ? String(xhttpOpts.mode) : undefined;

    const grpcOpts = p['grpc-opts'] as Record<string, unknown> | undefined;
    const grpcServiceName = grpcOpts?.['grpc-service-name'] ? String(grpcOpts['grpc-service-name']) : undefined;

    const isXhttp = network === 'xhttp' || network === 'splithttp';
    const isGrpc = network === 'grpc';

    const realityOpts = p['reality-opts'] as Record<string, unknown> | undefined;
    const reality =
      p.reality || realityOpts
        ? {
            publicKey: String(realityOpts?.['public-key'] || ''),
            shortId: String(realityOpts?.['short-id'] || ''),
            spiderX: realityOpts?.['spider-x'] ? String(realityOpts['spider-x']) : undefined,
            supportX25519Mlkem768:
              realityOpts?.['support-x25519mlkem768'] !== undefined
                ? Boolean(realityOpts['support-x25519mlkem768'])
                : true
          }
        : undefined;

    const echOpts = p['ech-opts'] as Record<string, unknown> | undefined;
    let echEnabled = false;
    let echDomain: string | undefined = undefined;
    let echDoh: string | undefined = undefined;

    if (p.ech) {
      const info = parseEchInfo(String(p.ech));
      echEnabled = info.enabled;
      echDomain = info.domain;
      echDoh = info.doh;
    } else if (echOpts && echOpts.enable === true) {
      echEnabled = true;
      if (echOpts['query-server-name']) echDomain = String(echOpts['query-server-name']);
      const rawDoh = echOpts['doh-server'] || echOpts.doh;
      if (rawDoh && /^https?:\/\//i.test(String(rawDoh))) {
        echDoh = String(rawDoh);
      }
    }

    const skipCertVerify = p['skip-cert-verify'] !== undefined ? Boolean(p['skip-cert-verify']) : false;
    const fingerprint = p['client-fingerprint'] ? String(p['client-fingerprint']).trim() : 'chrome';
    const alpn = Array.isArray(p.alpn) ? p.alpn.map(String) : undefined;

    let earlyDataLength: number | undefined = undefined;
    if (wsOpts?.['max-early-data']) {
      const parsedEd = parseInt(String(wsOpts['max-early-data']), 10);
      if (!isNaN(parsedEd) && parsedEd > 0) earlyDataLength = parsedEd;
    } else if (wsPath) {
      const edMatch = wsPath.match(/[?&]ed=([0-9]+)/);
      if (edMatch && edMatch[1]) {
        const parsedEd = parseInt(edMatch[1], 10);
        if (!isNaN(parsedEd) && parsedEd > 0) earlyDataLength = parsedEd;
      }
    }

    const clashObjCopy: Record<string, unknown> = { ...p };
    clashObjCopy.network = network;
    if (!alpn) {
      delete clashObjCopy.alpn;
    }

    if (reality) {
      const ro = { ...((clashObjCopy['reality-opts'] as Record<string, unknown>) || {}) };
      ro['public-key'] = reality.publicKey;
      ro['short-id'] = reality.shortId;
      if (reality.spiderX) ro['spider-x'] = reality.spiderX;
      if (ro['support-x25519mlkem768'] === undefined) {
        ro['support-x25519mlkem768'] = true;
      }
      clashObjCopy['reality-opts'] = ro;
      clashObjCopy.reality = true;
    }

    const node: ProxyNode = {
      type: 'vless',
      name,
      server,
      port,
      uuid,
      tls,
      sni,
      network,
      grpcServiceName,
      flow,
      wsPath,
      wsHeaders,
      earlyDataLength,
      reality,
      xhttpPath,
      xhttpHost,
      xhttpMode,
      udp: p.udp !== undefined ? Boolean(p.udp) : true,
      skipCertVerify,
      fingerprint,
      alpn,
      ech: echEnabled,
      echQueryServerName: echDomain,
      echDoh,
      clashObj: clashObjCopy
    };

    const sb: Record<string, unknown> = {
      tag: name,
      type: 'vless',
      server,
      server_port: port,
      uuid,
      packet_encoding: 'xudp'
    };
    if (tls) {
      const tlsObj: Record<string, unknown> = {
        enabled: true,
        server_name: sni,
        insecure: skipCertVerify,
        utls: { enabled: true, fingerprint }
      };
      if (alpn) tlsObj.alpn = alpn;
      if (echEnabled) {
        const echObj: Record<string, unknown> = { enabled: true };
        if (echDomain) echObj.query_server_name = echDomain;
        tlsObj.ech = echObj;
      }
      if (reality) {
        tlsObj.reality = { enabled: true, public_key: reality.publicKey, short_id: reality.shortId };
      }
      sb.tls = tlsObj;
    }
    if (flow) sb.flow = flow;
    if (network === 'ws') {
      const wsTransport: Record<string, unknown> = {
        type: 'ws',
        path: wsPath || '/',
        headers: wsHeaders
      };
      if (earlyDataLength) {
        wsTransport.max_early_data = earlyDataLength;
        wsTransport.early_data_header_name = 'Sec-WebSocket-Protocol';
      }
      sb.transport = wsTransport;
    } else if (isXhttp) {
      sb.transport = {
        type: 'splithttp',
        path: xhttpPath || '/',
        headers: xhttpHost ? { Host: xhttpHost } : undefined,
        mode: xhttpMode || 'auto'
      };
    } else if (isGrpc) {
      sb.transport = {
        type: 'grpc',
        service_name: grpcServiceName || ''
      };
    }
    node.singboxObj = sb;
    return node;
  }

  // 2. Shadowsocks
  if (type === 'ss' || type === 'shadowsocks') {
    const cipher = String(p.cipher || '');
    const password = String(p.password || '');
    if (!cipher) throw new Error(`[Clash YAML] Shadowsocks 節點 [${name}] 缺少 cipher (加密方法)`);
    if (!password) throw new Error(`[Clash YAML] Shadowsocks 節點 [${name}] 缺少 password (密碼)`);
    const udp = p.udp !== false;

    const node: ProxyNode = {
      type: 'shadowsocks',
      name,
      server,
      port,
      cipher,
      password,
      udp,
      clashObj: { ...p }
    };
    node.singboxObj = {
      tag: name,
      type: 'shadowsocks',
      server,
      server_port: port,
      method: cipher,
      password
    };
    return node;
  }

  // 3. VMess
  if (type === 'vmess') {
    const uuid = String(p.uuid || '');
    if (!uuid) throw new Error(`[Clash YAML] VMess 節點 [${name}] 缺少 uuid`);
    const tls = Boolean(p.tls);
    const sni = p.servername ? String(p.servername) : p.sni ? String(p.sni) : server;
    const network = p.network ? String(p.network).toLowerCase() : p['ws-opts'] ? 'ws' : 'tcp';
    const wsOpts = p['ws-opts'] as Record<string, unknown> | undefined;
    const wsPath = wsOpts?.path ? String(wsOpts.path) : undefined;
    const wsHeaders = wsOpts?.headers as Record<string, string> | undefined;
    const cipher = p.cipher ? String(p.cipher) : 'auto';

    let earlyDataLength: number | undefined = undefined;
    if (wsOpts?.['max-early-data']) {
      const parsedEd = parseInt(String(wsOpts['max-early-data']), 10);
      if (!isNaN(parsedEd) && parsedEd > 0) earlyDataLength = parsedEd;
    } else if (wsPath) {
      const edMatch = wsPath.match(/[?&]ed=([0-9]+)/);
      if (edMatch && edMatch[1]) {
        const parsedEd = parseInt(edMatch[1], 10);
        if (!isNaN(parsedEd) && parsedEd > 0) earlyDataLength = parsedEd;
      }
    }

    const node: ProxyNode = {
      type: 'vmess',
      name,
      server,
      port,
      uuid,
      cipher,
      tls,
      sni,
      network,
      wsPath,
      wsHeaders,
      earlyDataLength,
      udp: p.udp !== undefined ? Boolean(p.udp) : true,
      clashObj: { ...p, network }
    };
    const sb: Record<string, unknown> = {
      tag: name,
      type: 'vmess',
      server,
      server_port: port,
      uuid,
      security: cipher,
      packet_encoding: 'xudp'
    };
    if (tls) {
      sb.tls = { enabled: true, server_name: sni, insecure: p['skip-cert-verify'] ? Boolean(p['skip-cert-verify']) : false };
    }
    if (network === 'ws') {
      const wsTransport: Record<string, unknown> = { type: 'ws', path: wsPath || '/', headers: wsHeaders };
      if (earlyDataLength) {
        wsTransport.max_early_data = earlyDataLength;
        wsTransport.early_data_header_name = 'Sec-WebSocket-Protocol';
      }
      sb.transport = wsTransport;
    }
    node.singboxObj = sb;
    return node;
  }

  // 4. Trojan
  if (type === 'trojan') {
    const password = String(p.password || '');
    if (!password) throw new Error(`[Clash YAML] Trojan 節點 [${name}] 缺少 password (密碼)`);
    const sni = p.sni ? String(p.sni) : p.servername ? String(p.servername) : server;
    const skipCertVerify = p['skip-cert-verify'] !== undefined ? Boolean(p['skip-cert-verify']) : false;

    const node: ProxyNode = {
      type: 'trojan',
      name,
      server,
      port,
      password,
      tls: true,
      sni,
      skipCertVerify,
      udp: p.udp !== undefined ? Boolean(p.udp) : true,
      clashObj: { ...p }
    };
    node.singboxObj = {
      tag: name,
      type: 'trojan',
      server,
      server_port: port,
      password,
      tls: { enabled: true, server_name: sni, insecure: skipCertVerify }
    };
    return node;
  }

  // 5. Hysteria 2
  if (type === 'hysteria2' || type === 'hy2') {
    const password = String(p.password || p.auth || '');
    if (!password) throw new Error(`[Clash YAML] Hysteria2 節點 [${name}] 缺少 password / auth`);
    const sni = p.sni ? String(p.sni) : p.servername ? String(p.servername) : server;
    const skipCertVerify = p['skip-cert-verify'] !== undefined ? Boolean(p['skip-cert-verify']) : false;

    const node: ProxyNode = {
      type: 'hysteria2',
      name,
      server,
      port,
      password,
      tls: true,
      sni,
      skipCertVerify,
      udp: p.udp !== undefined ? Boolean(p.udp) : true,
      obfs: p.obfs ? String(p.obfs) : undefined,
      obfsPassword: p['obfs-password'] ? String(p['obfs-password']) : undefined,
      clashObj: { ...p }
    };
    const sb: Record<string, unknown> = {
      tag: name,
      type: 'hysteria2',
      server,
      server_port: port,
      password,
      tls: { enabled: true, server_name: sni, insecure: skipCertVerify }
    };
    if (node.obfs) {
      sb.obfs = { type: node.obfs, password: node.obfsPassword };
    }
    node.singboxObj = sb;
    return node;
  }

  // 6. TUIC
  if (type === 'tuic') {
    const uuid = String(p.uuid || '');
    const password = String(p.password || '');
    if (!uuid) throw new Error(`[Clash YAML] TUIC 節點 [${name}] 缺少 uuid`);
    const sni = p.sni ? String(p.sni) : p.servername ? String(p.servername) : server;
    const skipCertVerify = p['skip-cert-verify'] !== undefined ? Boolean(p['skip-cert-verify']) : false;
    const congestion_control = p['congestion-controller'] ? String(p['congestion-controller']) : 'bbr';
    const udp_relay_mode = p['udp-relay-mode'] ? String(p['udp-relay-mode']) : 'native';
    const alpn = Array.isArray(p.alpn) ? p.alpn.map(String) : ['h3'];

    const node: ProxyNode = {
      type: 'tuic',
      name,
      server,
      port,
      uuid,
      password,
      tls: true,
      sni,
      skipCertVerify,
      congestion_control,
      udp_relay_mode,
      alpn,
      udp: p.udp !== undefined ? Boolean(p.udp) : true,
      clashObj: { ...p }
    };
    node.singboxObj = {
      tag: name,
      type: 'tuic',
      server,
      server_port: port,
      uuid,
      password,
      congestion_control,
      udp_relay_mode,
      tls: { enabled: true, server_name: sni, alpn, insecure: skipCertVerify }
    };
    return node;
  }

  // 7. AnyTLS
  if (type === 'anytls') {
    const password = String(p.password || '');
    if (!password) throw new Error(`[Clash YAML] AnyTLS 節點 [${name}] 缺少 password`);
    const sni = p.sni ? String(p.sni) : p.servername ? String(p.servername) : server;
    const skipCertVerify = p['skip-cert-verify'] !== undefined ? Boolean(p['skip-cert-verify']) : false;
    const fingerprint = p['client-fingerprint'] ? String(p['client-fingerprint']).trim() : 'chrome';
    const alpn = Array.isArray(p.alpn) ? p.alpn.map(String) : undefined;

    const node: ProxyNode = {
      type: 'anytls',
      name,
      server,
      port,
      uuid: password,
      password,
      tls: true,
      sni,
      fingerprint,
      skipCertVerify,
      alpn,
      udp: p.udp !== undefined ? Boolean(p.udp) : true,
      clashObj: { ...p }
    };
    const sbTls: Record<string, unknown> = {
      enabled: true,
      server_name: sni,
      insecure: skipCertVerify,
      utls: { enabled: true, fingerprint }
    };
    if (alpn) sbTls.alpn = alpn;
    node.singboxObj = {
      tag: name,
      type: 'anytls',
      server,
      server_port: port,
      password,
      tls: sbTls
    };
    return node;
  }

  // 8. WireGuard
  if (type === 'wireguard') {
    const privateKey = String(p['private-key'] || '');
    const publicKey = String(p['public-key'] || '');
    if (!privateKey) throw new Error(`[Clash YAML] WireGuard 節點 [${name}] 缺少 private-key (私鑰)`);
    if (!publicKey) throw new Error(`[Clash YAML] WireGuard 節點 [${name}] 缺少 public-key (公鑰)`);
    if (!p.ip) throw new Error(`[Clash YAML] WireGuard 節點 [${name}] 缺少 ip (內網 IP)`);

    const ip = String(p.ip);
    const ipv6 = p.ipv6 ? String(p.ipv6) : undefined;
    const localAddress = [ip.includes('/') ? ip : `${ip}/32`];
    if (ipv6) localAddress.push(ipv6.includes('/') ? ipv6 : `${ipv6}/128`);
    const presharedKey = p['preshared-key'] ? String(p['preshared-key']) : undefined;
    const mtu = parseInt(String(p.mtu || 1420), 10) || 1420;
    const reserved = Array.isArray(p.reserved) ? p.reserved.map(Number) : undefined;

    const dnsList: string[] = p.dns
      ? Array.isArray(p.dns)
        ? p.dns.map(String).filter(Boolean)
        : [String(p.dns)].filter(Boolean)
      : [];

    const wgConfig: WireGuardConfig = {
      privateKey,
      localAddress,
      publicKey,
      presharedKey,
      mtu,
      reserved,
      dns: dnsList[0]
    };

    const clashCopy: Record<string, unknown> = { ...p };
    if (dnsList.length > 0) {
      clashCopy.dns = dnsList;
    } else {
      delete clashCopy.dns;
    }

    const node: ProxyNode = {
      type: 'wireguard',
      name,
      server,
      port,
      udp: true,
      wireguard: wgConfig,
      clashObj: clashCopy
    };
    node.singboxObj = {
      type: 'wireguard',
      tag: name,
      address: localAddress,
      private_key: privateKey,
      peers: [{ address: server, port, public_key: publicKey, allowed_ips: ['0.0.0.0/0', '::/0'] }],
      mtu
    };
    return node;
  }

  // 9. 兜底通用節點
  return {
    type,
    name,
    server,
    port,
    udp: true,
    clashObj: { ...p }
  };
}

export function parseClashYaml(content: string): ProxyNode[] {
  const nodes: ProxyNode[] = [];
  if (!/(^|\n)\s*proxies\s*:/i.test(content)) {
    return [];
  }
  const parsed = yaml.load(content);
  if (!parsed || typeof parsed !== 'object') return [];

  const rawProxies = (parsed as Record<string, unknown>).proxies;
  if (!Array.isArray(rawProxies)) return [];

  for (let i = 0; i < rawProxies.length; i++) {
    const p = rawProxies[i];
    if (!p || typeof p !== 'object') continue;
    try {
      const node = parseClashProxyItem(p as Record<string, unknown>, i);
      if (node) nodes.push(node);
    } catch {}
  }
  return nodes;
}

````

## File: src/parsers/wireguard.ts
````ts
// src/parsers/wireguard.ts
import { ProxyNode, WireGuardConfig } from '../types';
import { parseProxyUri } from './common';

export function parseShadowrocketWireGuard(line: string): ProxyNode {
  const eqIdx = line.indexOf('=');
  if (eqIdx === -1) throw new Error('[WireGuard] Shadowrocket 行格式錯誤');

  const name = line.substring(0, eqIdx).trim();
  const rightPart = line.substring(eqIdx + 1).trim();
  const parts = rightPart.split(',').map(s => s.trim());

  if (parts[0]?.toLowerCase() !== 'wireguard') throw new Error('[WireGuard] 非 WireGuard 行格式');

  const server = parts[1];
  const port = parseInt(parts[2], 10) || 51820;

  let privateKey = '';
  let publicKey = '';
  let presharedKey: string | undefined = undefined;
  let ip = '';
  let dns = '';
  let mtu = 1420;
  let reserved: number[] | undefined = undefined;

  for (let i = 3; i < parts.length; i++) {
    const p = parts[i];
    const kvIdx = p.indexOf('=');
    if (kvIdx === -1) continue;
    const k = p.substring(0, kvIdx).trim().toLowerCase();
    const v = p.substring(kvIdx + 1).trim().replace(/^["']|["']$/g, '');

    if (k === 'private-key' || k === 'privatekey') privateKey = v;
    else if (k === 'public-key' || k === 'publickey') publicKey = v;
    else if (k === 'preshared-key' || k === 'presharedkey') presharedKey = v;
    else if (k === 'ip') ip = v;
    else if (k === 'dns') dns = v;
    else if (k === 'mtu') mtu = parseInt(v, 10) || 1420;
    else if (k === 'reserved') reserved = v.split(',').map(n => parseInt(n.trim(), 10));
  }

  if (!server) throw new Error(`[WireGuard] 節點 [${name}] 缺少伺服器地址`);
  if (!privateKey) throw new Error(`[WireGuard] 節點 [${name}] 缺少 private-key (私鑰)`);
  if (!publicKey) throw new Error(`[WireGuard] 節點 [${name}] 缺少 public-key (公鑰)`);
  if (!ip) throw new Error(`[WireGuard] 節點 [${name}] 缺少 ip (內網 IP)`);

  const localAddress = ip.includes('/') ? [ip] : [`${ip}/32`];
  const dnsList = dns ? dns.split(',').map(d => d.trim()).filter(Boolean) : [];

  const wgConfig: WireGuardConfig = {
    privateKey,
    localAddress,
    publicKey,
    presharedKey,
    mtu,
    dns: dns || undefined,
    reserved
  };

  const node: ProxyNode = {
    type: 'wireguard',
    name,
    server,
    port,
    udp: true,
    wireguard: wgConfig
  };

  node.singboxObj = {
    type: 'wireguard',
    tag: name,
    address: localAddress,
    private_key: privateKey,
    peers: [
      {
        address: server,
        port,
        public_key: publicKey,
        allowed_ips: ['0.0.0.0/0', '::/0']
      }
    ],
    mtu
  };

  const clashObj: Record<string, unknown> = {
    name,
    type: 'wireguard',
    server: node.server,
    port: node.port,
    ip: localAddress[0]?.split('/')[0],
    ipv6: localAddress[1]?.split('/')[0],
    'public-key': publicKey,
    'private-key': privateKey,
    'preshared-key': presharedKey,
    mtu,
    udp: true,
    'remote-dns-resolve': true
  };
  if (dnsList.length > 0) clashObj.dns = dnsList;
  node.clashObj = clashObj;

  return node;
}

export function parseWireGuardConf(text: string): ProxyNode[] {
  const nodes: ProxyNode[] = [];
  const sections = text.split(/(?=\[Interface\])/i).filter(s => s.trim().length > 0);

  for (let idx = 0; idx < sections.length; idx++) {
    const sec = sections[idx];
    if (!/\[Interface\]/i.test(sec)) continue;

    const getVal = (key: string): string => {
      const match = sec.match(new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*(.*?)[ \\t]*(?:#.*)?$`, 'mi'));
      return match ? match[1].trim() : '';
    };

    let name = '';
    const peerPart = sec.split(/\[Peer\]/i)[1] || '';
    const peerComments = peerPart.match(/^[ \t]*#[ \t]*(.*?)$/gm);
    if (peerComments) {
      for (const c of peerComments) {
        const clean = c.replace(/^[ \t]*#[ \t]*/, '').trim();
        if (clean && !clean.includes('=') && !clean.toLowerCase().startsWith('key for')) {
          name = clean;
          break;
        }
      }
    }

    if (!name) {
      const comments = sec.match(/^[ \t]*#[ \t]*(.*?)$/gm);
      if (comments) {
        for (const c of comments) {
          const clean = c.replace(/^[ \t]*#[ \t]*/, '').trim();
          if (clean && !clean.includes('=') && !clean.toLowerCase().startsWith('key for')) {
            name = clean;
            break;
          }
        }
      }
    }

    const privateKey = getVal('PrivateKey');
    const addressStr = getVal('Address');
    const rawDns = getVal('DNS');
    const publicKey = getVal('PublicKey');
    const presharedKey = getVal('PresharedKey') || undefined;
    const endpoint = getVal('Endpoint');
    const mtuStr = getVal('MTU');
    const mtu = mtuStr ? parseInt(mtuStr, 10) : 1420;

    if (!privateKey) throw new Error(`[WireGuard] 第 ${idx + 1} 組配置缺少必要欄位: PrivateKey (私鑰)`);
    if (!addressStr) throw new Error(`[WireGuard] 第 ${idx + 1} 組配置缺少必要欄位: Address (客戶端內網 IP)`);
    if (!/\[Peer\]/i.test(sec)) throw new Error(`[WireGuard] 第 ${idx + 1} 組配置缺少 [Peer] 節點區塊`);
    if (!publicKey) throw new Error(`[WireGuard] 第 ${idx + 1} 組配置缺少必要欄位: PublicKey (節點公鑰)`);
    if (!endpoint) throw new Error(`[WireGuard] 第 ${idx + 1} 組配置缺少必要欄位: Endpoint (伺服器端點 IP:Port)`);

    let server = endpoint;
    let port = 51820;
    const lastColon = endpoint.lastIndexOf(':');
    if (lastColon !== -1) {
      server = endpoint.slice(0, lastColon).trim();
      if (server.startsWith('[') && server.endsWith(']')) {
        server = server.slice(1, -1);
      }
      port = parseInt(endpoint.slice(lastColon + 1).trim(), 10) || 51820;
    }

    if (!name) name = `WireGuard-${server}`;

    const localAddress = addressStr.split(',').map(s => s.trim()).filter(Boolean);
    const dnsList = rawDns ? rawDns.split(',').map(s => s.trim()).filter(Boolean) : [];

    const wgConfig: WireGuardConfig = {
      privateKey,
      localAddress,
      publicKey,
      presharedKey,
      mtu,
      dns: rawDns || undefined
    };

    const node: ProxyNode = {
      type: 'wireguard',
      name,
      server,
      port,
      udp: true,
      wireguard: wgConfig
    };

    node.singboxObj = {
      type: 'wireguard',
      tag: name,
      address: localAddress,
      private_key: privateKey,
      peers: [
        {
          address: server,
          port,
          public_key: publicKey,
          allowed_ips: ['0.0.0.0/0', '::/0']
        }
      ],
      mtu
    };

    const clashObj: Record<string, unknown> = {
      name,
      type: 'wireguard',
      server: node.server,
      port: node.port,
      ip: localAddress[0]?.split('/')[0],
      ipv6: localAddress[1]?.split('/')[0],
      'public-key': publicKey,
      'private-key': privateKey,
      'preshared-key': presharedKey,
      mtu,
      udp: true,
      'remote-dns-resolve': true
    };
    if (dnsList.length > 0) clashObj.dns = dnsList;
    node.clashObj = clashObj;

    nodes.push(node);
  }

  return nodes;
}

export function parseWireGuard(urlStr: string): ProxyNode {
  const parsed = parseProxyUri(urlStr, 51820);
  if (!parsed) throw new Error('[WireGuard] URI 格式無效');

  const params = parsed.params;
  const name = parsed.hash || 'WireGuard';
  const privateKey = parsed.username;
  const rawIp = params.get('address') || params.get('ip') || '';
  const publicKey = params.get('publickey') || params.get('public_key') || params.get('pk') || '';
  const presharedKey = params.get('presharedkey') || params.get('preshared_key') || params.get('psk') || undefined;
  const mtu = parseInt(params.get('mtu') || '1420', 10);
  const rawDns = params.get('dns') || '';
  const reserved = params.get('reserved') ? params.get('reserved')!.split(',').map(n => parseInt(n.trim(), 10)) : undefined;

  if (!privateKey) throw new Error(`[WireGuard] 節點 [${name}] 缺少 privatekey (私鑰)`);
  if (!publicKey) throw new Error(`[WireGuard] 節點 [${name}] 缺少 publickey (公鑰)`);
  if (!parsed.hostname) throw new Error(`[WireGuard] 節點 [${name}] 缺少伺服器地址`);
  if (!rawIp) throw new Error(`[WireGuard] 節點 [${name}] 缺少 address / ip (內網 IP)`);

  const localIps = rawIp.split(',').map(s => (s.trim().includes('/') ? s.trim() : `${s.trim()}/32`));
  const dnsList = rawDns ? rawDns.split(',').map(d => d.trim()).filter(Boolean) : [];

  const wgConfig: WireGuardConfig = {
    privateKey,
    localAddress: localIps,
    publicKey,
    presharedKey,
    mtu,
    reserved,
    dns: rawDns || undefined
  };

  const node: ProxyNode = {
    type: 'wireguard',
    name,
    server: parsed.hostname,
    port: parsed.port,
    udp: true,
    wireguard: wgConfig
  };

  node.singboxObj = {
    type: 'wireguard',
    tag: name,
    address: localIps,
    private_key: privateKey,
    peers: [
      {
        address: parsed.hostname,
        port: parsed.port,
        public_key: publicKey,
        allowed_ips: ['0.0.0.0/0', '::/0']
      }
    ],
    mtu
  };

  const clashObj: Record<string, unknown> = {
    name,
    type: 'wireguard',
    server: node.server,
    port: node.port,
    ip: localIps[0]?.split('/')[0],
    ipv6: localIps[1]?.split('/')[0],
    'public-key': publicKey,
    'private-key': privateKey,
    'preshared-key': presharedKey,
    mtu,
    udp: true,
    'remote-dns-resolve': true
  };
  if (dnsList.length > 0) clashObj.dns = dnsList;
  node.clashObj = clashObj;

  return node;
}

````

## File: src/parsers/masque.ts
````ts
// src/parsers/masque.ts
import { ProxyNode, MasqueConfig } from '../types';
import { parseProxyUri } from './common';

export interface RawMasqueConfig {
  private_key?: string;
  'private-key'?: string;
  endpoint_v4?: string;
  endpoint_v6?: string;
  endpoint_pub_key?: string;
  'public-key'?: string;
  public_key?: string;
  server?: string;
  port?: number | string;
  ipv4?: string;
  ipv6?: string;
  ip?: string;
  name?: string;
  uri?: string;
  sni?: string;
  servername?: string;
  server_name?: string;
  congestion_controller?: string;
  'congestion-controller'?: string;
  congestion_control?: string;
  cca?: string;
  cc?: string;
  dns?: string[] | string;
  mtu?: number | string;
  udp?: boolean;
  'remote-dns-resolve'?: boolean;
  [key: string]: unknown;
}

export function buildMasqueNode(config: RawMasqueConfig, index = 0): ProxyNode {
  const privateKey = (config.private_key || config['private-key'] || '').trim();
  const rawPubKey = (config.endpoint_pub_key || config.public_key || config['public-key'] || '').trim();
  const publicKey = rawPubKey.replace(/-----BEGIN[^-]+-----|-----END[^-]+-----|[\r\n\s]/g, '');
  const server = (config.server || config.endpoint_v4 || '').trim();
  const port = parseInt(String(config.port || 443), 10) || 443;
  const rawIpv4 = (config.ip || config.ipv4 || '').trim();

  if (!privateKey) throw new Error(`[MASQUE] 第 ${index + 1} 個節點缺少必要欄位: private_key (私鑰)`);
  if (!publicKey) throw new Error(`[MASQUE] 第 ${index + 1} 個節點缺少必要欄位: public_key / endpoint_pub_key (公鑰)`);
  if (!server) throw new Error(`[MASQUE] 第 ${index + 1} 個節點缺少必要欄位: server / endpoint_v4 (伺服器端點)`);
  if (!rawIpv4) throw new Error(`[MASQUE] 第 ${index + 1} 個節點缺少必要欄位: ip / ipv4 (客戶端內網 IP)`);

  const localIpv4 = rawIpv4.includes('/') ? rawIpv4 : `${rawIpv4}/32`;

  let localIpv6: string | undefined = undefined;
  if (config.ipv6) {
    const rawIpv6 = String(config.ipv6).trim();
    localIpv6 = rawIpv6.includes('/') ? rawIpv6 : `${rawIpv6}/128`;
  }

  const name = config.name || (index > 0 ? `WARP-MASQUE-${index + 1}` : 'WARP-MASQUE');
  const uri = config.uri && String(config.uri).trim() ? String(config.uri).trim() : 'https://cloudflareaccess.com';
  const customSni = config.sni || config.servername || config.server_name;
  const sni = customSni && String(customSni).trim() ? String(customSni).trim() : 'www.microsoft.com';

  const rawCc =
    config.cca ||
    config.cc ||
    config.congestion_control ||
    config.congestion_controller ||
    config['congestion-controller'];
  const congestionController = rawCc && String(rawCc).trim() ? String(rawCc).trim() : 'bbr';
  const mtu = config.mtu ? parseInt(String(config.mtu), 10) || 1280 : 1280;

  let dnsList: string[] = [];
  if (Array.isArray(config.dns) && config.dns.length > 0) {
    dnsList = config.dns.map(d => String(d).trim()).filter(Boolean);
  } else if (typeof config.dns === 'string' && config.dns.trim()) {
    dnsList = config.dns.split(',').map(d => d.trim()).filter(Boolean);
  } else {
    dnsList = ['1.1.1.1', '8.8.8.8'];
  }

  const remoteDnsResolve =
    config['remote-dns-resolve'] !== undefined ? Boolean(config['remote-dns-resolve']) : true;

  const masqueConfig: MasqueConfig = {
    privateKey,
    publicKey,
    localIpv4,
    localIpv6,
    mtu,
    uri,
    sni,
    congestion_controller: congestionController,
    dns: dnsList
  };

  const node: ProxyNode = {
    type: 'masque',
    name,
    server,
    port,
    udp: true,
    sni,
    masque: masqueConfig
  };

  node.singboxObj = {
    type: 'masque',
    tag: name,
    server,
    server_port: port,
    private_key: privateKey,
    public_key: publicKey,
    ip: localIpv4,
    ...(localIpv6 ? { ipv6: localIpv6 } : {}),
    uri,
    congestion_control: congestionController,
    mtu,
    tls: {
      enabled: true,
      server_name: sni
    }
  };

  const originalClashProps = { ...config };
  const cleanKeys = [
    'private_key', 'private-key', 'public_key', 'public-key', 'endpoint_pub_key',
    'endpoint_v4', 'endpoint_v6', 'endpoint_h2_v4', 'endpoint_h2_v6',
    'ipv4', 'license', 'id', 'access_token', 'MASQUE导航'
  ];
  for (const k of cleanKeys) {
    delete originalClashProps[k];
  }

  node.clashObj = {
    ...originalClashProps,
    name,
    type: 'masque',
    server,
    port,
    'private-key': privateKey,
    'public-key': publicKey,
    ip: localIpv4.split('/')[0],
    ...(localIpv6 ? { ipv6: localIpv6.split('/')[0] } : {}),
    uri,
    mtu,
    udp: config.udp !== undefined ? Boolean(config.udp) : true,
    'remote-dns-resolve': remoteDnsResolve,
    'congestion-controller': congestionController,
    dns: dnsList,
    sni
  };

  return node;
}

export function parseMasqueConfigs(text: string): ProxyNode[] {
  const nodes: ProxyNode[] = [];
  const trimmed = text.trim();

  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      parsed.forEach((item, idx) => {
        const n = buildMasqueNode(item as RawMasqueConfig, idx);
        if (n) nodes.push(n);
      });
      if (nodes.length > 0) return nodes;
    } else if (typeof parsed === 'object' && parsed !== null) {
      const n = buildMasqueNode(parsed as RawMasqueConfig, 0);
      if (n) return [n];
    }
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('[MASQUE]')) {
      throw err;
    }
  }

  const objectMatches = trimmed.match(/\{[^{}]*["']private_key["'][^{}]*\}/g);
  if (objectMatches) {
    objectMatches.forEach((rawObj, idx) => {
      const obj = JSON.parse(rawObj) as RawMasqueConfig;
      const n = buildMasqueNode(obj, idx);
      if (n) nodes.push(n);
    });
  }

  return nodes;
}

export function parseMasqueUri(urlStr: string): ProxyNode {
  const parsed = parseProxyUri(urlStr, 443);
  if (!parsed) throw new Error('[MASQUE] URI 格式無效，無法解析');

  const privateKey = parsed.username;
  const params = parsed.params;
  const publicKey = params.get('public_key') || params.get('pk') || '';
  const ipv4 = params.get('ip') || '';
  const ipv6 = params.get('ipv6') || undefined;
  const mtu = parseInt(params.get('mtu') || '1280', 10);
  const name = parsed.hash || 'WARP-MASQUE';

  if (!privateKey) throw new Error('[MASQUE] 缺少必要欄位: private_key (私鑰)');
  if (!publicKey) throw new Error('[MASQUE] 缺少必要欄位: public_key (公鑰)');
  if (!parsed.hostname) throw new Error('[MASQUE] 缺少必要欄位: server (伺服器地址)');
  if (!ipv4) throw new Error('[MASQUE] 缺少必要欄位: ip (客戶端內網 IP)');

  const uri = params.get('uri') && params.get('uri')!.trim() ? params.get('uri')!.trim() : 'https://cloudflareaccess.com';
  const sni = params.get('sni') && params.get('sni')!.trim() ? params.get('sni')!.trim() : 'www.microsoft.com';

  const rawCc =
    params.get('cca') ||
    params.get('cc') ||
    params.get('congestion_control') ||
    params.get('congestion_controller') ||
    params.get('congestion-controller');
  const congestionController = rawCc && rawCc.trim() ? rawCc.trim() : 'bbr';

  const dnsParam = params.get('dns');
  const dnsList = dnsParam ? dnsParam.split(',').map(d => d.trim()).filter(Boolean) : ['1.1.1.1', '8.8.8.8'];

  const masqueConfig: MasqueConfig = {
    privateKey,
    publicKey,
    localIpv4: ipv4.includes('/') ? ipv4 : `${ipv4}/32`,
    localIpv6: ipv6 ? (ipv6.includes('/') ? ipv6 : `${ipv6}/128`) : undefined,
    mtu,
    uri,
    sni,
    congestion_controller: congestionController,
    dns: dnsList
  };

  const node: ProxyNode = {
    type: 'masque',
    name,
    server: parsed.hostname,
    port: parsed.port,
    udp: true,
    sni,
    masque: masqueConfig
  };

  node.singboxObj = {
    type: 'masque',
    tag: name,
    server: parsed.hostname,
    server_port: parsed.port,
    private_key: privateKey,
    public_key: publicKey,
    ip: masqueConfig.localIpv4,
    ...(masqueConfig.localIpv6 ? { ipv6: masqueConfig.localIpv6 } : {}),
    uri,
    congestion_control: congestionController,
    mtu,
    tls: {
      enabled: true,
      server_name: sni
    }
  };

  node.clashObj = {
    name,
    type: 'masque',
    server: parsed.hostname,
    port: parsed.port,
    'private-key': privateKey,
    'public-key': publicKey,
    ip: ipv4.split('/')[0],
    ...(ipv6 ? { ipv6: ipv6.split('/')[0] } : {}),
    uri,
    mtu,
    udp: true,
    'remote-dns-resolve': true,
    'congestion-controller': congestionController,
    dns: dnsList,
    sni
  };

  return node;
}

````

## File: src/types.ts
````ts
export interface Env {
  SUB_CACHE: KVNamespace;
  PAGE_PASSWORD?: string;
}

export interface WireGuardConfig {
  privateKey: string;
  localAddress: string[];
  publicKey?: string;
  presharedKey?: string;
  mtu?: number;
  reserved?: number[];
  dns?: string;
}

export interface MasqueConfig {
  privateKey: string;
  publicKey: string;
  localIpv4?: string;
  localIpv6?: string;
  mtu?: number;
  uri?: string;
  sni?: string;
  congestion_controller?: string;
  dns?: string[];
}

export interface RealityConfig {
  publicKey: string;
  shortId: string;
  spiderX?: string;
  supportX25519Mlkem768?: boolean;
}

export interface ProxyNode {
  type: string;
  name: string;
  server: string;
  port: number;
  uuid?: string;
  password?: string;
  cipher?: string;
  udp?: boolean;
  tls?: boolean;
  sni?: string;
  alpn?: string[];
  fingerprint?: string;
  flow?: string;
  network?: string;
  wsPath?: string;
  wsHeaders?: Record<string, string>;
  earlyDataLength?: number;
  grpcServiceName?: string;
  reality?: RealityConfig;
  obfs?: string;
  obfsPassword?: string;
  skipCertVerify?: boolean;
  singboxObj?: Record<string, unknown>;
  clashObj?: Record<string, unknown>;
  congestion_control?: string;
  udp_relay_mode?: string;
  // VLESS SplitHTTP (xhttp)
  xhttpPath?: string;
  xhttpHost?: string;
  xhttpMode?: string;
  // WireGuard / WARP
  wireguard?: WireGuardConfig;
  // Cloudflare WARP MASQUE
  masque?: MasqueConfig;
  // ECH (Encrypted Client Hello)
  ech?: boolean;
  echQueryServerName?: string;
  echDoh?: string;
}

export interface CachedTemplate {
  content: string;
  updatedAt: number;
}

export type OperationLogAction =
  | '獲取訂閱'
  | '登入後台'
  | '登入失敗'
  | '異常存取'
  | '新增配置'
  | '修改配置'
  | '刪除配置'
  | '儲存短連結';

export interface OperationLogEntry {
  time: string;
  ip: string;
  region: string;
  asn: string;
  action: OperationLogAction;
  url: string;
  ua: string;
}

export interface TgConfig {
  enabled: boolean;
  botToken: string;
  chatId: string;
}

export interface TgConfigPublicView {
  enabled: boolean;
  hasToken: boolean;
  maskedToken: string;
  chatId: string;
}

````

## File: src/services/audit.ts
````ts
// src/services/audit.ts
import { Env, OperationLogAction, OperationLogEntry } from '../types';
import { sendTgNotification } from './telegram';

export const LOGS_KEY = 'operation_logs';
export const MAX_LOGS = 200;

interface CfProperties {
  country?: string;
  city?: string;
  asn?: number;
  asOrganization?: string;
}

export function formatUtc8Time(date = new Date()): string {
  const utc8 = new Date(date.getTime() + 8 * 60 * 60 * 1000);
  const y = utc8.getUTCFullYear();
  const m = String(utc8.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc8.getUTCDate()).padStart(2, '0');
  const hh = String(utc8.getUTCHours()).padStart(2, '0');
  const mm = String(utc8.getUTCMinutes()).padStart(2, '0');
  const ss = String(utc8.getUTCSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

export function sanitizeLogUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const urlVal = u.searchParams.get('url');
    if (urlVal && urlVal.length > 48) {
      u.searchParams.set('url', urlVal.slice(0, 48) + '...');
    }
    const tokenVal = u.searchParams.get('token');
    if (tokenVal) {
      const masked = tokenVal.length > 8 ? `${tokenVal.slice(0, 3)}***${tokenVal.slice(-3)}` : '***';
      u.searchParams.set('token', masked);
    }
    const result = u.toString().replace(/%2A/g, '*');
    return result.length > 160 ? result.slice(0, 157) + '...' : result;
  } catch {
    return rawUrl.length > 160 ? rawUrl.slice(0, 157) + '...' : rawUrl;
  }
}

export function getClientMeta(request: Request): { ip: string; region: string; asn: string; ua: string } {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'Unknown';
  const cf = (request as unknown as { cf?: CfProperties }).cf;
  const country = cf?.country ? String(cf.country) : '';
  const city = cf?.city ? String(cf.city) : '';
  const region = [country, city].filter(Boolean).join(' ') || 'Unknown';
  const asnNum = cf?.asn ? `AS${cf.asn}` : '';
  const asOrg = cf?.asOrganization ? String(cf.asOrganization) : '';
  const asn = [asnNum, asOrg].filter(Boolean).join(' ') || 'Unknown';
  const rawUa = request.headers.get('User-Agent') || 'Unknown';
  const ua = rawUa.length > 150 ? rawUa.slice(0, 147) + '...' : rawUa;
  return { ip, region, asn, ua };
}

export async function appendOperationLog(
  request: Request,
  env: Env,
  action: OperationLogAction,
  ctxForTg?: ExecutionContext
): Promise<void> {
  if (!env.SUB_CACHE) return;
  try {
    const meta = getClientMeta(request);
    const entry: OperationLogEntry = {
      time: formatUtc8Time(),
      ip: meta.ip,
      region: meta.region,
      asn: meta.asn,
      action,
      url: sanitizeLogUrl(request.url),
      ua: meta.ua
    };
    const raw = await env.SUB_CACHE.get(LOGS_KEY);
    let logs: OperationLogEntry[] = [];
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        logs = parsed as OperationLogEntry[];
      }
    }
    logs.unshift(entry);
    if (logs.length > MAX_LOGS) {
      logs.length = MAX_LOGS;
    }
    await env.SUB_CACHE.put(LOGS_KEY, JSON.stringify(logs));

    if (ctxForTg && typeof ctxForTg.waitUntil === 'function') {
      ctxForTg.waitUntil(sendTgNotification(env, entry));
    } else {
      await sendTgNotification(env, entry);
    }
  } catch {}
}

export function scheduleLog(
  request: Request,
  env: Env,
  ctx: ExecutionContext | undefined,
  action: OperationLogAction
): void {
  const task = appendOperationLog(request, env, action);
  if (ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(task);
  } else {
    void task;
  }
}

````

## File: src/services/auth.ts
````ts
// src/services/auth.ts
import { Env } from '../types';
import { timingSafeEqualStr } from '../utils';

export function hasPasswordConfigured(env: Env): boolean {
  return Boolean(env.PAGE_PASSWORD && env.PAGE_PASSWORD.trim() !== '');
}

export function checkAuth(request: Request, env: Env): boolean {
  if (!hasPasswordConfigured(env)) {
    return true;
  }
  const clientPwd = request.headers.get('X-Password') || '';
  return timingSafeEqualStr(clientPwd, env.PAGE_PASSWORD!.trim());
}

````

## File: src/services/telegram.ts
````ts
// src/services/telegram.ts
import {
  Env,
  OperationLogAction,
  OperationLogEntry,
  TgConfig,
  TgConfigPublicView
} from '../types';

export const TG_CONFIG_KEY = 'tg_config';

export function maskBotToken(token: string): string {
  const t = token.trim();
  if (!t) return '';
  if (t.length <= 12) return '***';
  return `${t.slice(0, 6)}***${t.slice(-4)}`;
}

export function escapeHtmlForTg(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function getActionEmoji(action: OperationLogAction): string {
  if (action === '獲取訂閱') return '🟢';
  if (action === '登入後台') return '🟠';
  if (action === '登入失敗' || action === '異常存取') return '🔴';
  return '🔵';
}

export async function getStoredTgConfig(env: Env): Promise<TgConfig> {
  if (!env.SUB_CACHE) {
    return { enabled: false, botToken: '', chatId: '' };
  }
  try {
    const raw = await env.SUB_CACHE.get(TG_CONFIG_KEY);
    if (!raw) return { enabled: false, botToken: '', chatId: '' };
    const parsed = JSON.parse(raw) as Partial<TgConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      botToken: typeof parsed.botToken === 'string' ? parsed.botToken : '',
      chatId: typeof parsed.chatId === 'string' ? parsed.chatId : ''
    };
  } catch {
    return { enabled: false, botToken: '', chatId: '' };
  }
}

export function toPublicTgView(cfg: TgConfig): TgConfigPublicView {
  return {
    enabled: cfg.enabled,
    hasToken: Boolean(cfg.botToken),
    maskedToken: maskBotToken(cfg.botToken),
    chatId: cfg.chatId
  };
}

export async function postTelegramMessage(
  botToken: string,
  chatId: string,
  text: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const cleanToken = botToken.trim().replace(/[^a-zA-Z0-9:_-]/g, '');
    if (!cleanToken) return { ok: false, error: 'Bot Token 格式無效' };
    const resp = await fetch(`https://api.telegram.org/bot${cleanToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId.trim(),
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      })
    });
    const data = (await resp.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
    if (!resp.ok || !data?.ok) {
      return { ok: false, error: data?.description || `HTTP ${resp.status}` };
    }
    return { ok: true };
  } catch (err: unknown) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function sendTgNotification(env: Env, entry: OperationLogEntry): Promise<void> {
  if (!env.SUB_CACHE) return;
  try {
    const cfg = await getStoredTgConfig(env);
    if (!cfg.enabled || !cfg.botToken || !cfg.chatId) return;

    const emoji = getActionEmoji(entry.action);
    const msg = [
      `🔔 <b>SubConverter Pro 操作通知</b>`,
      ``,
      `📌 <b>操作類型：</b>${emoji} ${escapeHtmlForTg(entry.action)}`,
      `🕒 <b>時間 (UTC+8)：</b><code>${escapeHtmlForTg(entry.time)}</code>`,
      `🌐 <b>IP：</b><code>${escapeHtmlForTg(entry.ip)}</code>`,
      `📍 <b>地區：</b>${escapeHtmlForTg(entry.region)}`,
      `🏢 <b>ASN：</b>${escapeHtmlForTg(entry.asn)}`,
      `🔗 <b>URL：</b><code>${escapeHtmlForTg(entry.url)}</code>`,
      `📱 <b>UA：</b><code>${escapeHtmlForTg(entry.ua)}</code>`
    ].join('\n');

    await postTelegramMessage(cfg.botToken, cfg.chatId, msg);
  } catch {}
}

````

## File: src/services/node-loader.ts
````ts
// src/services/node-loader.ts
import { ProxyNode } from '../types';
import { parseContent } from '../parsers';
import { deduplicateNodeNames, groupNodesByFlag } from '../utils';
import { fetchWithTimeout } from '../generators/common';

export interface TrafficInfo {
  totalUpload: number;
  totalDownload: number;
  totalTotal: number;
  minExpire: number;
  hasTrafficInfo: boolean;
}

export interface LoadNodesResult {
  nodes: ProxyNode[];
  errors: string[];
  traffic: TrafficInfo;
}

interface UpstreamFetchOutcome {
  parsed: ProxyNode[];
  hasInfo: boolean;
  upload: number;
  download: number;
  total: number;
  expire: number;
  error?: string;
}

function parseUserInfoHeader(userInfo: string | null): {
  hasInfo: boolean;
  upload: number;
  download: number;
  total: number;
  expire: number;
} {
  if (!userInfo) {
    return { hasInfo: false, upload: 0, download: 0, total: 0, expire: 0 };
  }
  const uploadMatch = userInfo.match(/upload=(\d+)/i);
  const downloadMatch = userInfo.match(/download=(\d+)/i);
  const totalMatch = userInfo.match(/total=(\d+)/i);
  const expireMatch = userInfo.match(/expire=(\d+)/i);

  return {
    hasInfo: true,
    upload: uploadMatch ? parseInt(uploadMatch[1], 10) : 0,
    download: downloadMatch ? parseInt(downloadMatch[1], 10) : 0,
    total: totalMatch ? parseInt(totalMatch[1], 10) : 0,
    expire: expireMatch ? parseInt(expireMatch[1], 10) : 0
  };
}

async function fetchUpstreamDirect(upstreamUrl: string): Promise<UpstreamFetchOutcome> {
  const userAgents = ['v2rayNG/1.8.5', 'clash.meta'];
  let lastError = '無法獲取上游訂閱內容';

  for (let attempt = 0; attempt < userAgents.length; attempt++) {
    try {
      const separator = upstreamUrl.includes('?') ? '&' : '?';
      const fetchUrl = `${upstreamUrl}${separator}t=${Date.now()}`;
      const resp = await fetchWithTimeout(
        fetchUrl,
        { headers: { 'User-Agent': userAgents[attempt], Accept: '*/*' } },
        9000
      );

      if (!resp.ok) {
        lastError = `HTTP ${resp.status}`;
      } else {
        const text = await resp.text();
        if (!text || text.trim().startsWith('<')) {
          lastError = '上游回傳空白或 HTML 頁面';
        } else {
          const parsed = await parseContent(text);
          if (parsed.length > 0) {
            const info = parseUserInfoHeader(resp.headers.get('subscription-userinfo'));
            return { parsed, ...info };
          }
          lastError = '未解析到任何有效節點';
        }
      }
    } catch (err: unknown) {
      lastError = err instanceof Error ? err.message : String(err);
    }

    if (attempt === 0) {
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }

  return {
    parsed: [],
    hasInfo: false,
    upload: 0,
    download: 0,
    total: 0,
    expire: 0,
    error: `[${upstreamUrl}] 失敗原因: ${lastError}`
  };
}

export async function loadNodes(urlParam: string): Promise<ProxyNode[]> {
  const trimmed = urlParam.trim();
  if (!trimmed) return [];

  if (/\[Interface\]/i.test(trimmed) && /\[Peer\]/i.test(trimmed)) {
    try {
      return await parseContent(trimmed);
    } catch {
      return [];
    }
  }

  if (/["']private_key["']/i.test(trimmed) && (trimmed.includes('{') || trimmed.includes('['))) {
    try {
      return await parseContent(trimmed);
    } catch {
      return [];
    }
  }

  if (/(^|\n)\s*proxies\s*:/i.test(trimmed)) {
    try {
      return await parseContent(trimmed);
    } catch {
      return [];
    }
  }

  const inputs = urlParam
    .split(/[\n\r|]+/)
    .map(i => i.trim())
    .filter(Boolean);

  const results = await Promise.all(
    inputs.map(async t => {
      if (t.startsWith('http')) {
        const res = await fetchUpstreamDirect(t);
        return res.parsed;
      }
      try {
        return await parseContent(t);
      } catch {
        return [] as ProxyNode[];
      }
    })
  );

  return results.flat();
}

export async function loadNodesWithTraffic(urlParam: string): Promise<LoadNodesResult> {
  const allNodes: ProxyNode[] = [];
  const errors: string[] = [];
  let totalUpload = 0;
  let totalDownload = 0;
  let totalTotal = 0;
  let minExpire = 0;
  let hasTrafficInfo = false;

  const trimmedParam = urlParam.trim();

  if (/\[Interface\]/i.test(trimmedParam) && /\[Peer\]/i.test(trimmedParam)) {
    try {
      const parsed = await parseContent(trimmedParam);
      allNodes.push(...parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`[WireGuard 配置] 失敗原因: ${msg}`);
    }
  } else if (/["']private_key["']/i.test(trimmedParam) && (trimmedParam.includes('{') || trimmedParam.includes('['))) {
    try {
      const parsed = await parseContent(trimmedParam);
      allNodes.push(...parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`[MASQUE 配置] 失敗原因: ${msg}`);
    }
  } else if (/(^|\n)\s*proxies\s*:/i.test(trimmedParam)) {
    try {
      const parsed = await parseContent(trimmedParam);
      allNodes.push(...parsed);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`[Clash YAML 配置] 失敗原因: ${msg}`);
    }
  } else {
    const inputs = urlParam
      .split(/[\n\r|]+/)
      .map(s => s.trim())
      .filter(Boolean);

    const batchResults = await Promise.all(
      inputs.map(async (trimmed): Promise<UpstreamFetchOutcome> => {
        if (trimmed.startsWith('http')) {
          return fetchUpstreamDirect(trimmed);
        }

        try {
          const parsed = await parseContent(trimmed);
          return { parsed, hasInfo: false, upload: 0, download: 0, total: 0, expire: 0 };
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : String(err);
          return { parsed: [], hasInfo: false, upload: 0, download: 0, total: 0, expire: 0, error: msg };
        }
      })
    );

    for (const item of batchResults) {
      allNodes.push(...item.parsed);
      if (item.error) {
        errors.push(item.error);
      }

      if (item.hasInfo) {
        hasTrafficInfo = true;
        totalUpload += item.upload;
        totalDownload += item.download;
        totalTotal += item.total;
        if (item.expire > 0 && (minExpire === 0 || item.expire < minExpire)) {
          minExpire = item.expire;
        }
      }
    }
  }

  return {
    nodes: allNodes,
    errors,
    traffic: { totalUpload, totalDownload, totalTotal, minExpire, hasTrafficInfo }
  };
}

function buildFilterRegex(param: string): RegExp {
  const parts = param
    .split('|')
    .map(part => {
      const trimmed = part.trim();
      if (!trimmed) return '';
      const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return escaped.replace(/[xXｘＸ×]/g, '[xXｘＸ×]');
    })
    .filter(Boolean);
  return new RegExp(parts.join('|'), 'i');
}

export function filterAndRenameNodes(
  nodes: ProxyNode[],
  includeParam: string,
  excludeParam: string,
  renameParam: string
): ProxyNode[] {
  let filteredNodes = nodes;

  if (renameParam) {
    const rules = renameParam.split('|');
    for (const rule of rules) {
      const trimmedRule = rule.trim();
      if (!trimmedRule) continue;

      if (trimmedRule.startsWith('DEL-')) {
        const search = trimmedRule.substring(4);
        if (search) {
          filteredNodes.forEach(node => {
            if (node.name) node.name = node.name.split(search).join('');
          });
        }
      } else if (trimmedRule.includes('-')) {
        const idx = trimmedRule.indexOf('-');
        const search = trimmedRule.substring(0, idx).trim();
        const replace = trimmedRule.substring(idx + 1).trim();

        if (search && replace !== undefined) {
          if (search.toUpperCase() === 'ALL') {
            filteredNodes.forEach(node => {
              node.name = replace;
            });
          } else {
            filteredNodes.forEach(node => {
              if (node.name) node.name = node.name.split(search).join(replace);
            });
          }
        }
      }
    }
  }

  if (includeParam) {
    const includeRegex = buildFilterRegex(includeParam);
    filteredNodes = filteredNodes.filter(node => includeRegex.test(node.name));
  }

  if (excludeParam) {
    const excludeRegex = buildFilterRegex(excludeParam);
    filteredNodes = filteredNodes.filter(node => !excludeRegex.test(node.name));
  }

  const sortedNodes = groupNodesByFlag(filteredNodes);
  return deduplicateNodeNames(sortedNodes);
}

````

## File: README.md
````md
# ⚡ CF Sub Converter Pro

基於 Cloudflare Workers 的全能 Serverless 訂閱轉換與節點中樞。擁有 **Dark Liquid Glass（深邃暗夜液態玻璃）** 現代介面、GitHub 遠端規則即時直讀與內嵌容災架構（支援 **Sing-Box / Clash Meta / Honk** 三端模板獨立解耦）、自訂短代碼全字元（大小寫/符號）1:1 完整保留、**自訂高強度存取 Token 與防列舉隱匿保護**、私密配置管理安全鎖、**操作日誌審計與 Telegram Bot 即時通知系統**、國旗萬國對齊系統、**Argo 隧道 2.0 自動化生成器**，以及 **OpenWrt Honk / DAE (eBPF 內核級透明代理) 與 Doona Web UI 深度適配**。支援將各類代理節點一鍵轉換為 **Sing-Box / Clash Meta (Mihomo) / Honk (DAE) / Surge 5 / Quantumult X / Loon / Base64** 格式，並提供全平台專屬喚醒協議（Deep Link）與行動條碼掃描自動導入。

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/sammy0101/cf-sub-converter)

---

## 🌟 核心特性

### 1. 🔌 全主流與新興協議深度解析
- **完整 Clash / Mihomo YAML 跨協議智慧解析**：
  - 支援將任何網上下載或機場提供的完整 `.yaml` 設定檔整份貼入主輸入框。
  - 後端解析器自動跳過頂層 `port:`、`rules:` 與策略組，精準提取 `proxies:` 陣列中的所有節點，並無縫轉換為 Sing-Box、Honk、Surge、Base64 等任何目標格式。
- **VLESS-Reality 現代核心完整適配**：
  - 支援最新 `xhttp` / `splithttp`、`Reality`、`Vision`、`WebSocket (含 ?ed=2560 Early Data 規範化)`、`gRPC`。
  - **抗量子 PQC 握手適配 (`support-x25519mlkem768`)**：轉換至 Clash Meta (Mihomo) 時自動於 `reality-opts` 注入 `'support-x25519mlkem768': true` 與 `spider-x` (`spx`)，徹底解決 Xray-core `v26.7.11+` 強制校驗 `X25519MLKEM768` 導致的握手失敗與斷流問題。
- **Cloudflare WARP MASQUE 萬能解析與高階調優**：
  - **多元來源識別**：支援貼入單一 JSON 物件、多組連續 JSON 物件、標準 JSON 陣列 `[ { ... } ]`、單行 `masque://` URI，或包含 MASQUE 的 Clash YAML 設定檔。
  - **Mihomo 專屬全規格補齊**：自動注入 `uri: https://cloudflareaccess.com`、`sni: www.microsoft.com`（防封鎖偽裝）、`congestion-controller: bbr`，以及 `dns: [1.1.1.1, 8.8.8.8]`。
  - **客戶端 IP 遮罩規範化**：針對 Clash 自動剝離子網掩碼（純 IP：`172.16.0.2`），避免舊版或部分核心解析異常；針對 Sing-Box 精準保留標準 CIDR（`172.16.0.2/32`）。
  - **Shadowrocket（小火箭）自動點亮 BBR**：在 Base64 明文 URI 中注入多別名 `cca=bbr`、`cc=bbr` 與 `congestion_control=bbr`，小火箭掃碼導入後**「擁塞控制」自動精確設定為 `bbr`**。
  - **Sing-Box 戰未來支援**：輸出結構完整對齊現代規範與社群擴展分支（如 `sing-box-lx`、`sing-box-extended`），內嵌 `congestion_control: "bbr"` 與 `tls` 物件。
- **WireGuard 官方 `.conf` 深度支援（支援多組批次貼入）**：
  - 直接貼入多組 Proton VPN、Mullvad 或 WARP 的 `[Interface] ... [Peer] ...` 設定檔，自動批次辨識並分割為獨立節點。
  - 自動提取 Proton 專屬 NetShield 內部 DNS（`10.2.0.1`），完整保留原生去廣告與極致防洩漏功能。
  - 智慧辨識伺服器備註與國家標籤（例如 `# JP-FREE#23` 自動轉換為 `🇯🇵 JP-FREE#23`）。
- **ECH (Encrypted Client Hello) 零腦補動態適配**：
  - 嚴格依照節點輸入解析 ECH，僅在節點自帶以 `https://` 開頭的 DoH 時才掛載自訂解析器，絕不胡亂捏造 IP 或虛構網域。
  - 完美對齊節點偽裝域名（SNI）或指定之 ECH 查詢網域。
- **WebSocket ALPN 智慧鎖定**：自動為 WS+TLS 節點指定 `alpn: ["http/1.1"]`，解決 Cloudflare 邊緣節點錯誤協商 HTTP/2 導致的斷流問題；其餘協議（Reality、gRPC、TCP）維持靈活原生協商。
- **Shadowsocks-2022**：完整支援 `2022-blake3-*` 多端口與服務端密鑰。
- **其他協議**：Trojan、VMess、Hysteria 2 (`hy2`)、TUIC、AnyTLS。

### 2. 📱 全生態客戶端適配與一鍵喚醒 (Deep Link)
- **自適應識別 (Adaptive)**：自動依據請求客戶端的 `User-Agent` 回傳對應格式。
- **Clash Meta (Mihomo)**：
  - YAML 格式，內建 Fake-IP、並發 DoH 分流、流量嗅探與動態策略組。
  - **完整 `fake-ip-filter` 護欄**：整合 OpenClash 官方預設黑名單與 Aethersailor 推薦修復項，涵蓋局域網保留域、NCSI 連通性測試、NTP 校時、主機遊戲 STUN NAT 穿透、Google Play 更新防轉圈，以及 `rule-set:cn` / `private` / `apple` 真實 IP 直連。
- **Sing-Box (1.14+ 現代規範)**：
  - 完整符合現代標準，WireGuard 自動歸入頂層現代 `endpoints` 結構，徹底消除廢棄與語法錯誤。
  - **Fake-IP 查詢類型精準過濾**：嚴格限定 `fakeip-dns` 僅處理 `A` 與 `AAAA` 查詢，徹底消滅 iOS / macOS 發送 `HTTPS (Type 65)` 查詢引發的 `only IP queries are supported by fakeip` 報錯。
  - **DNS 域名解析器自動補齊**：為所有採用網域名稱的 DoH 伺服器（含動態生成的 ECH DoH）自動注入 `domain_resolver: "system-dns"`，完整相容 Sing-Box 1.14+ 規範。
  - 國外代理流量採用 Fake-IP 封裝網域名稱，國內/內網流量自動使用 Real-IP 直連。
- **OpenWrt Honk / DAE (`Honk_Rules.DAE` ➔ `/etc/honk/config.dae`)**：
  - **獨立遠端模板解耦與極速生成**：可直接於 GitHub 修改 `Honk_Rules.DAE`；請求 `?target=honk` 時自動跳過冗餘的上游節點下載與並行抓取模板，實現毫秒級產出。
  - **Honk 最新版核心特性調優**：配置 `dial_mode: domain`、`store_subscribe: true`（斷網重啟自動從快取恢復節點）、`nfqueue_enable: true`（持有 LAN UDP 首包防丟包）、`udp_warm_node_count: 0` 與 `preconnect_node_count: 0`（保護路由器記憶體），以及現代列表引號語法 `udp_check_dns: 'dns.google:53', '8.8.8.8', '2001:4860:4860::8888'`。
  - **自適應綜合評分策略 (`policy: score`) 與標準識別碼**：所有策略組採用標準識別碼（`AI`, `Microsoft`, `Game`, `Apple`, `Global`, `Fallback`）並全面配置為 Honk 主打的 **`policy: score`**，依據真實連線品質自動挑選最佳出站節點，同時保持 Doona AST 語法樹完整定位。
  - **DNS 現代調優**：配置 `client_subnet: auto` 改善 CDN 在地性、`qtype(https) -> reject`，並具備海外 DoH 回傳中國 IP 時自動退回 `localdns` 重解析的挽救機制。
  - **旁路由（雙網關）專屬優化**：私有網段規則採用純 `dip(geoip:private) -> direct`（排除 `must`），加上 `sing-box`、`mihomo`、`frpc`、`einat` 進程直連防回環。
  - **自動化訂閱與雲端 AI 規則連動**：透過 `subscription` 區塊每 12 小時直連更新與轉換結果 1:1 完全一致的 Base64 訂閱網址（若配置設有 Token 會自動透傳），並即時拉取 GitHub `geosite_ai_hk_proxy.dae`。
- **Surge 5**：標準 `.conf` 格式，支援 Proxy、Proxy Group、分流規則與 `[WireGuard ...]` 獨立專屬區塊。
- **Quantumult X**：支援包含 `vless=` 在內的標準 `server_remote` 節點清單。
- **Loon**：標準 `[Proxy]` 格式。
- **通用 Base64 / Shadowrocket (小火箭)**：
  - 完整對齊標準 URI 結構（私鑰、公鑰、IP、DNS、MTU、CCA/BBR 與 Keepalive 參數全規格映射），解決小火箭解碼錯誤並支援原生通連。
- **🚀 專屬喚醒二維碼與自動命名**：
  - 點擊 QR Code 圖示自動產生符合各客戶端規範的條碼（採統一 Dark Liquid Glass 視窗）。
  - 手機相機或 App 掃描全自動填入名稱與網址，亦可點擊按鈕直接喚醒 App 一鍵導入。

### 3. 🏷️ 短連結雲端儲存與自訂存取 Token 防掃描保護
- **自訂存取 Token 與隨機生成（防暴力掃描）**：
  - 支援於主表單或「新增／編輯配置」彈窗填寫 **`自訂存取 Token`**，亦可點擊 **`🎲 隨機生成`** 利用瀏覽器密碼學隨機數（`crypto.getRandomValues`）產生 24 位高強度英數 Token。
  - **裸短連結自動失效 + 防列舉隱匿 (Anti-Enumeration)**：設定 Token 後，原本不帶 Token 的裸短連結（如 `/EDT`）立即失效；若請求未附帶 `?token=` 或以 Constant-Time 比對失敗，後端統一回傳與不存在路徑完全一致的 **`404 Not Found`**，徹底阻斷路徑字典探測。
  - **防覆蓋劫持保護**：已受 Token 保護的短代碼禁止未經 `PAGE_PASSWORD` 授權透過公開 `/save` 接口覆蓋。
  - **全平台與 Honk 自動透傳**：載入受保護配置時，所有平台連結、QR Code 及 Honk 內嵌 `subscription` 網址皆會自動帶上 `?token=`；留空 Token 則維持一般短連結運作。
- **大小寫字母與特殊符號 1:1 完全保留**：
  - 點選已儲存的配置時，自訂短路徑名稱完整保留原始大小寫字母（如 `HK-VIP-Pro`）、符號、Emoji 與中文，不再強制轉換為小寫。
  - 網址生成器整合標準安全轉義（`encodeURIComponent`），確保包含特殊字元或空白時 HTTP 路由不被截斷，並能精確於 KV 還原對應配置。
- **路徑短代碼命名同步**：
  - 設定自訂短代碼（如 `My_Sub`），客戶端拉取時，後端自動下發標準 HTTP 標頭：
    - `Profile-Title: My_Sub`
    - `Subscription-Title: My_Sub`
    - `Content-Disposition: inline; filename="My_Sub.json"`

### 4. 🔐 私密配置管理、操作日誌審計與 Telegram Bot 推播 (`PAGE_PASSWORD`)
- **公私分明與 Fail-Closed 安全設計**：
  - **公開使用**：通用訂閱轉換、節點過濾、Argo 隧道生成、客戶端訂閱更新一律開放。
  - **私密保護**：下方的「已儲存的配置」、「查看操作日誌」與「消息通知設定」共用同一組 `PAGE_PASSWORD` 安全鎖；**若未設定 `PAGE_PASSWORD`，日誌與通知 API 預設回傳 `403 Forbidden` 禁用讀取**，防止敏感憑證與訪客隱私外洩。
- **永久記住登入狀態與精準錯誤透傳**：解鎖成功後瀏覽器（`localStorage`）自動保持登入，重開網頁免重複輸入（自動記錄一筆 `登入後台`），並提供隨時「🔒 鎖定」按鈕同步隱藏配置、日誌與通知設定；後端操作失敗時會結構化回傳真實 HTTP 狀態碼與異常原因，避免誤報。
- **操作日誌審計與效能防護**：
  - **零延遲背景追蹤**：客戶端獲取訂閱與異常存取透過 `ctx.waitUntil()` 非同步寫入 KV，管理操作與錯誤登入嘗試則同步寫入確保即時呈現。
  - **完整遙測欄位（UTC+8）**：原生讀取 Cloudflare `request.cf` 記錄時間、訪客 IP、國家／城市、ASN 與電信業者、4 色操作標籤（🟢 `獲取訂閱` / 🟠 `登入後台` / 🔴 `登入失敗`、`異常存取` / 🔵 `新增/修改/刪除配置/儲存短連結`）、自動遮罩 `?token=` 與截斷過長 URL 後的請求路徑與 User-Agent。
  - **Workers 免費版護欄與即時同步**：僅滾動保留最新 **200 筆** 紀錄（防止 10ms CPU 超時），支援首頁折疊預覽、彈窗全欄位檢視、15 秒／切回分頁自動同步、手動刷新與 **清空日誌**。
- **Telegram Bot 即時推播系統**：
  - 直接於網頁前端「參數配置」設定 **Bot Token** 與 **Chat ID**（後端讀取時自動遮罩敏感字元 `123456***abcd`），並提供一鍵 **「發送測試訊息」** 與 **「? 新手申請教學彈窗」**。
  - 啟用後，所有日誌事件（包含異常 Token 掃描警報）皆會透過 `ctx.waitUntil()` 背景即時推播至您的 Telegram，不影響訂閱下載速度。

### 5. 🛡️ 99.99% GitHub 模板邊緣加速、極速並行抓取與雙重容災架構
- **GitHub 遠端模板邊緣快取 (60 秒 TTL + `?force=1` 強制刷新)**：
  - 遠端規則模板（`Sing-Box_Rules.JSON`、`Clash_Rules.YAML`、`Honk_Rules.DAE`）整合 Cloudflare `caches.default` 60 秒邊緣快取，徹底移除寫入 KV 之 `tpl:*` 冗餘鍵值，重複更新毫秒級響應；若剛修改 GitHub 模板需立即生效，只需在訂閱網址加上 `&force=1` 即可強制穿透刷新。
- **多上游並行抓取與超時保護**：
  - 多筆上游機場連結採用 `Promise.all` 並發下載並設定 6 秒獨立超時護欄，徹底解決單一慢速或失效上游拖垮整體訂閱更新速度的問題。
- **雙重容災降級保證**：
  - 請求流程為：`邊緣快取` ➔ `GitHub 即時獲取 (4秒超時)` ➔ `內嵌應急模板兜底`。
  - 若遇 GitHub 服務波動、網路逾時或 429 限流，系統自動無縫回退至內建純淨版預設模板，確保訂閱拉取 100% 成功。
- **專屬純淨儲存**：KV 空間專門用於儲存用戶自訂短連結、私密收藏配置、操作審計日誌、TG 通知設定與 Argo 部署腳本。

### 6. 🌀 Argo 隧道 2.0 一鍵生成器（附完整內建教學彈窗 `?`）
- **優選 IP / 官方域名注入**：支援填入 Cloudflare Clean IP（如 `104.16.80.1`）或優選網域，自動完成連接伺服器與 SNI/Host 映射，顯著降低延遲。
- **極簡 VPS 命令**：腳本自動上傳至 KV 快取（1 小時有效），透過 `curl -sSL ... | bash` 極速完成部署。
- **智慧探測與修復**：VPS 端自動探測 443 / 80 本地監聽連接埠、TLS 狀態與 Host Header 重寫。

### 7. 🔍 智慧篩選、名稱替換與黃金國旗排版
- **雙向過濾**：支援「僅保留」與「排除」規則（多組用 `|` 隔開，如 `HK|TW` 或 `5x`），內建 `x`/`X`/`×` 字符相容匹配。
- **名稱替換**：支援 `DEL-關鍵字`（刪除）、`尋找-替換`，以及 `ALL-新名稱`（一鍵統改所有節點名稱）。
- **黃金 22 地區國旗排序**：自動為節點補上國旗 Emoji，依亞太核心（港、台、日、星、韓）➔ 歐美主流（美、英、加、澳）順序緊密分群，並自動對重複節點編號。

### 8. 📊 流量與到期日加總透傳
- 自動從上游多個機場擷取並加總上傳、下載與總流量，計算最近的到期時間，透過標準 `subscription-userinfo` 標頭透傳，完美點亮客戶端流量資訊條。

---

## 🚀 部署教學

### 方法一：一鍵按鈕快速部署 (最推薦、零設定自動託管)

點擊本說明文件上方的 **Deploy to Cloudflare Workers** 按鈕。

* **零設定自動託管**：Cloudflare 網頁部署精靈會引導您登入，並**在背景全自動為您建立並對接好所需的 KV 命名空間（`SUB_CACHE`）**。
* **自建 CI/CD (Workers Builds)**：Cloudflare 會在您的 GitHub 下自動建立此專案的複製倉庫。未來只要在 GitHub 修改並 `git push`，Cloudflare 就會自動在端點編譯部署。

---

### 方法二：手動 Fork 本專案並使用 GitHub Actions 手動觸發部署 (需設定 Secrets)

如果您選擇**手動 Fork 本項目**並利用倉庫內建的 `.github/workflows/deploy.yml` 進行部署（為避免分批修改檔案時重複觸發，此工作流已設定為**手動觸發模式 `workflow_dispatch`**），請依照以下步驟操作：

1. **Fork 本專案**：
   點擊本倉庫右上角的 **`Fork`** 按鈕，將專案複製一份到您的 GitHub 帳號下。

2. **建立 Cloudflare KV 命名空間**：
   - 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
   - 點擊左側選單的 **`Storage & Databases` (儲存與資料庫)** ➔ **`KV`**。
   - 點擊 **`Create a namespace`**，輸入名稱（例如 `SUB_CACHE`），建立完成後複製其 **Namespace ID**。

3. **設定 GitHub Repository Secrets**：
   前往您 Fork 出來的 GitHub 倉庫頁面，依次點擊：
   **`Settings`** ➔ **`Secrets and variables`** ➔ **`Actions`** ➔ **`New repository secret`**，添加以下三個密鑰：

   | 密鑰名稱 (Secret Name) | 說明與獲取方式 |
   | :--- | :--- |
   | **`CF_API_TOKEN`** | **Cloudflare API 權杖**<br>獲取方式：Cloudflare 首頁 ➔ 右上角「我的個人資料」➔「API 權杖」➔「建立權杖」➔ 選擇「編輯 Cloudflare Workers」模板（需具備 Workers 與 KV 的編輯權限）。 |
   | **`CF_ACCOUNT_ID`** | **Cloudflare 帳戶 ID**<br>獲取方式：登入 Cloudflare ➔ 點擊任意網域或 Worker 頁面，在右側欄位即可找到「帳戶 ID (Account ID)」。 |
   | **`CF_KV_ID`** | **KV 命名空間 ID**<br>獲取方式：填入步驟 2 中建立的 `SUB_CACHE` 命名空間 ID。 |

4. **手動觸發部署**：
   - 確認所有程式碼修改皆已提交至 `main` 分支後，前往 GitHub 倉庫的 **`Actions`** 標籤頁。
   - 點擊左側的 **`Deploy to Cloudflare Workers`** 工作流。
   - 點擊右側的 **`Run workflow`** ➔ **`Run workflow`**，即可一次完成編譯並發布至 Cloudflare Workers。

---

### 方法三：本地手動編譯部署 (Wrangler CLI)

1. **克隆專案並安裝依賴**：
   ```bash
   git clone https://github.com/sammy0101/cf-sub-converter.git
   cd cf-sub-converter
   npm install
   ```

2. **建立 KV 命名空間**：
   ```bash
   wrangler kv:namespace create SUB_CACHE
   ```
   *將終端機回傳的 `id` 替換至 `wrangler.toml` 中的 `KV_ID_PLACEHOLDER`。*

3. **發布至 Cloudflare**：
   ```bash
   npm run deploy
   ```

---

## 🔐 設定私密管理密碼（PAGE_PASSWORD）

若要啟用「已儲存的配置」安全密碼鎖、**「操作日誌審計系統」** 與 **「Telegram Bot 通知」**，推薦直接在 Cloudflare Dashboard 中設定為 **Secret（加密機密）**，無論重新部署多少次都**永遠不會丟失**：

1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/) ➔ 點進您的 Worker。
2. 點擊頂部的 **`Settings` (設定)** ➔ **`Variables and Secrets` (變數與機密)**。
3. 點擊 **`Add variable`** 或 **`Add secret`**：
   - **名稱**：`PAGE_PASSWORD`
   - **值**：輸入您的管理密碼（例如 `MyPass888`）
   - 點擊欄位旁的 **`Encrypt` (加密)** 按鈕鎖定。
4. 點擊 **`Save and deploy` (儲存並部署)** 即可立即生效！

---

## 📖 使用指南

### 1. 視覺化 Web 面板 (Dark Liquid Glass)
訪問您部署完成的 Workers 網址：
- **資料來源設定**：
  - 貼上完整 **Clash Meta (.yaml) 設定檔**、機場訂閱連結、WireGuard `.conf` 設定檔（支援多組 `[Interface]...[Peer]` 連續貼入）、Cloudflare WARP MASQUE JSON（支援陣列或多個物件），或各類代理節點。
- **過濾與替換**：設定保留/排除關鍵字或名稱替換規則。
- **短連結雲端儲存與 Token 保護**：設定自訂短代碼（如 `My_Sub`）與選填存取 Token（支援一鍵隨機生成 24 位高強度密鑰），規則將自動打包存入 KV，大小寫與字元原樣保留。
- **多平台訂閱面板**：
  - 複製對應客戶端的訂閱連結（含 Sing-Box、Clash Meta、Honk/DAE、Surge、Base64 等，如有設定 Token 會自動附帶 `?token=`）。
  - 點擊 QR Code 圖示彈出專屬喚醒視窗，手機相機或 App 掃描自動填入，或點擊「🚀 一鍵打開並導入」直接喚醒 App。
- **Argo 隧道 2.0**：可隨時點擊標題列右側 **`?`** 按鈕開啟詳細圖解教學，依步驟完成 VLESS / VMess 隧道轉換與 VPS 部署。
- **配置收藏、操作日誌與 TG 通知**：輸入管理密碼解鎖後，可自由管理私密配置、於「查看操作日誌」即時追蹤所有請求與異常存取，並於「消息通知設定」配置與測試 Telegram Bot 即時推播。

---

### 2. API 調用與外部前端對接

#### 當作標準 SubConverter 後端使用
本專案內建標準 `/sub` 與 `/version` 端點，可直接填入任何開源 `sub-web` 前端的「後端地址 (Backend URL)」：
```text
https://your-worker.workers.dev
```

#### URL 參數手動轉換

| 參數 | 說明 | 範例 |
| :--- | :--- | :--- |
| `url` | 原始訂閱連結、YAML 或節點內容（需 URL 編碼） | `https://example.com/sub` |
| `token` | 自訂存取 Token（僅於該短連結設有 Token 時強制校驗） | `token=4lhO9kXKa8bZR6ReAxPp5JRE` |
| `target` | 目標格式：`clash` / `singbox` / `honk` (或 `dae`) / `surge` / `quanx` / `loon` / `base64` | `target=honk` |
| `include` | 僅保留符合正則之節點 | `include=HK\|TW` |
| `exclude` | 排除符合正則之節點（自動相容乘號 `×`） | `exclude=5x\|官網` |
| `rename` | 名稱替換（刪除：`DEL-字串`、替換：`A-B`、統改：`ALL-名稱`） | `rename=DEL-[69云]\|ALL-JP` |
| `name` | 自訂客戶端訂閱名稱（覆蓋預設檔名） | `name=my-vip-sub` |
| `force` / `nocache` | 強制穿透 60 秒邊緣快取，立即向 GitHub 抓取最新模板 | `force=1` |

**完整調用範例**：
```http
# 轉換原始訂閱為 Clash Meta 格式，僅保留香港，並刪除廣告名稱
https://your-worker.workers.dev/sub?url=<URL編碼>&target=clash&include=HK&rename=DEL-[廣告]

# 讀取設有 Token 保護的短連結為 Sing-Box 格式
https://your-worker.workers.dev/<自訂短連結名稱>?token=<Token>&target=singbox

# 讀取短連結為 OpenWrt Honk (config.dae) 格式（內部 subscription 與前端 Base64 連結 1:1 一致）
https://your-worker.workers.dev/<自訂短連結名稱>?token=<Token>&target=honk
```

---

## 🛡️ 內建分流群組 (Sing-Box / Clash Meta / Honk)

> *註：OpenWrt Honk (`Honk_Rules.DAE`) 採用標準識別碼（`AI`, `Microsoft`, `Game`, `Apple`, `Global`, `Fallback`）並全面啟用 Honk 主打的 **`policy: score`** 自適應綜合評分策略，系統會自動篩選品質最佳之節點出站。*

| 圖示 | Sing-Box / Clash 策略組 | Honk 識別碼 | 路由邏輯 |
| :--- | :--- | :--- | :--- |
| 🚀 | 節點選擇 | *(直接分流至對應群組)* | 手動指定出站節點 / 主代理 |
| ⚡ | 自動選擇 | `policy: score` | URL Test / 綜合評分自動挑選最佳節點 |
| 💬 | AI 服務 | `AI` | 針對 OpenAI / Claude / AI Studio 專屬分流 |
| 🍎 | 蘋果服務 | `Apple` | Apple 相關服務直連或代理 |
| Ⓜ️ | 微軟服務 | `Microsoft` | Microsoft 服務直連或代理 |
| 🎮 | 遊戲平台 | `Game` | Steam / Epic / EA / Ubisoft / Blizzard |
| 🌐 | 非中國 | `Global` | 全球主流網站（Google、Telegram、YouTube 等） |
| 🇨🇳 | 國內服務 | `direct` | 中國大陸 IP 與網域自動精準直連 |
| 🏠 | 私有網絡 | `direct` | 區域網路 (LAN) 直連 |
| 🛑 | 廣告攔截 | `block` | 阻擋常見廣告與追蹤器 (AdBlock) |
| 🐟 | 漏網之魚 | `Fallback` | Final Match 未命中規則之預設路由 |

---

## ❓ 常見問題排錯 (FAQ)

### 1. 如何防止自訂短連結被惡意掃描器或爬蟲猜測盜用？
- **第一道防線（應用程式層）**：於「新增／編輯配置」中點擊 **`🎲 隨機生成`** 為配置加上 24 位高強度隨機 **Token**。設定後，原本無 Token 的裸短連結會徹底失效並回傳與不存在路徑相同的 `404 Not Found`（防列舉），同時觸發操作日誌 🔴 **`異常存取`** 與 Telegram 告警。
- **第二道防線（Cloudflare 邊緣 WAF）**：建議在 Cloudflare Dashboard ➔ **安全性 (Security) ➔ WAF ➔ 速率限制規則** 新增一條免費規則（例如：同一個 IP 於 10 秒內請求超過 20 次直接封鎖），即可在封包抵達 Worker 前於邊緣層擋下高頻掃描，節省 KV 讀取次數。

### 2. 在 OpenWrt 旁路由（雙網關）使用 Honk / DAE 時，為什麼私有網段不能加 `(must)`？
- **原因說明**：
  - 在旁路由架構中，主路由與旁路由位於同一個 L2 廣播網段。
  - 若在私有 IP 規則寫上 `dip(geoip:private) -> direct(must)`，Linux 核心會強制跳過 eBPF 狀態鏈直接發送，繞過了 DAE 的 Conntrack（連接追蹤）與 SNAT 偽裝。
  - 主路由收到 DNS 查詢後，會跨過旁路由直接回覆客戶端，造成**非對稱路由（Asymmetric Routing）**。客戶端因來源 IP 不匹配直接丟棄回覆，造成全網 DNS 癱瘓。
- **解法**：
  - 本專案產出的 Honk 配置已採用 `dip(geoip:private) -> direct`，保留 eBPF 狀態追蹤，在旁路由與單臂路由環境下均可順暢連通。

### 3. 為什麼 Sing-Box 日誌會看到 `outbound/block[REJECT]: operation not permitted` 紅字報錯？
- **原因說明**：
  - 這是 Sing-Box 的**正常廣告攔截行為**。當規則集（如 `rs-ads`）識別到追蹤器網域（如 `app-analytics-services.com`）並將其轉發至 `type: "block"` 出站時，核心會主動回傳系統級拒絕碼 `EPERM` (`operation not permitted`) 來切斷連線，並以 `ERROR` 等級印出日誌。
  - 若於手機手遊中因廣告被攔截而領不到看廣告獎勵，可在 Sing-Box 首頁將 **`🛑 廣告攔截`** 暫時切換為 `DIRECT`，領取獎勵後再切回 `REJECT`。

### 4. 為什麼操作日誌與 Telegram 通知顯示「未設定管理密碼，預設禁用」？
- **原因說明**：
  - 操作日誌包含訪客真實 IP、所在城市地區、ASN 與完整的訂閱請求連結，而 Telegram 配置則包含高敏感的 Bot Token。
  - 為防止在未設定密碼的公開環境下資料與憑證外洩，系統採用 **Fail-Closed** 安全原則：必須在 Cloudflare Workers 環境變數中設定 `PAGE_PASSWORD` 後，日誌與通知功能才會啟用並於解鎖後呈現。

### 5. 為什麼官方原版 Sing-Box 無法使用 MASQUE 節點？如何在 Sing-Box 使用 WARP？
- **原因說明**：
  - **MASQUE 協議現狀**：官方 `SagerNet/sing-box` 主線尚未合併 MASQUE 模組（若強行載入會報 `unknown outbound type: masque`）。目前僅社群擴展分支（如 `sing-box-lx`、`sing-box-extended`）支援 MASQUE。
  - **協議不可互轉**：MASQUE（ECDSA P-256 / HTTP/3）與 WireGuard（Curve25519 / UDP）是兩套完全獨立的密碼學體系，轉換器無法直接將 MASQUE 金鑰轉換成 WireGuard 節點。
- **解法（官方 Sing-Box 如何使用 WARP）**：
  - 若需在官方原版 Sing-Box 使用 WARP，請直接獲取 **WARP 的 WireGuard 設定檔**（例如使用 `wgcf` 工具產生內含 `[Interface]...[Peer]` 的 `.conf` 檔）。
  - 將該 WireGuard `.conf` 貼入本轉換器，即可轉出符合官方規範的頂層現代 `endpoints` 結構，流暢連通。

### 6. WireGuard 節點在小火箭（Shadowrocket）測速顯示超時/紅燈（TCP 無延遲），但打開開關能正常上網？
- **原因**：WireGuard 是工作在第 3 層（網路層）的虛擬網卡 TUN 隧道協議。小火箭首頁的「連通性測試」預設發送的是 **TCP/HTTP Ping**；在開關未開啟前，TUN 路由尚未真正建立，因此向私有 DNS（如 Proton 的 `10.2.0.1`）發起的 TCP 域名解析必定超時。
- **說明**：這是所有包含內部私有 DNS 的 WireGuard / WARP 節點在小火箭中的**正常現象**。只要連線開關開啟後能順暢瀏覽網頁，即代表功能完全正常。若需測出數值，可在小火箭「設定」➔「測試方法」中切換為 **ICMP** 測速。

### 7. 某些優選節點（如 `www.visa.cn`）在小火箭測速顯示綠燈，但在 Sing-Box / Clash 上連不上？
- **原因**：
  - **小火箭 TCP Ping 假象**：小火箭預設只測 TCP 握手。`www.visa.cn` 的真實伺服器目前已遷至阿里雲香港（`47.75.18.65`），TCP 端口能通（顯示 2ms 綠燈），但**阿里雲節點根本不具備 Cloudflare Workers 的反代回源功能**，實際上根本無法上網。
  - **Sing-Box 真實業務探測**：Sing-Box 的測速發起的是真正的 HTTP 204 端到端業務測試（`https://www.gstatic.com/generate_204`），握手失敗立即如實回報紅燈。
- **解法**：請避免使用 `.cn` 結尾的過期優選域名，建議改用真正的官方 Anycast 節點（如 `www.visa.com`、`icook.hk`、`mfa.gov.ua` 或純 IP `162.159.198.2`）。

---

## 📁 專案架構

```text
cf-sub-converter/
├── src/
│   ├── index.ts                 # Worker 核心入口與路由分發
│   ├── types.ts                 # 嚴格 TypeScript 類型定義（節點、日誌、TG 設定模型）
│   ├── utils.ts                 # Base64 安全編碼、國旗對齊與去重演算法
│   ├── config/
│   │   └── rules.ts             # 遠端規則網址與三端內嵌應急降級模板
│   ├── parsers/
│   │   ├── index.ts             # 萬能解析入口與 Base64 自動辨識
│   │   ├── common.ts            # 通用 URI 正則、ECH 與 IP 判斷工具
│   │   ├── uri.ts               # VLESS / VMess / Trojan / SS / Hy2 / TUIC / AnyTLS
│   │   ├── wireguard.ts         # WireGuard (.conf / URI / Shadowrocket)
│   │   ├── masque.ts            # Cloudflare WARP MASQUE (JSON / URI)
│   │   └── clash-yaml.ts        # 完整 Clash YAML proxies 陣列解析
│   ├── generators/
│   │   ├── index.ts             # 多平台格式生成器統一匯出
│   │   ├── common.ts            # 邊緣快取模板讀取、超時保護與 JSON 註解防禦濾網
│   │   ├── uri.ts               # 明文 URI 與 Base64 導出
│   │   ├── singbox.ts           # Sing-Box 1.14+ 現代規範配置生成
│   │   ├── clash.ts             # Clash Meta (Mihomo) YAML 配置生成
│   │   ├── honk.ts              # OpenWrt Honk / DAE (Honk_Rules.DAE) 並行生成
│   │   └── legacy.ts            # Surge 5 / Quantumult X / Loon 配置生成
│   ├── services/
│   │   ├── auth.ts              # PAGE_PASSWORD 鑒權與 Fail-Closed 安全檢查
│   │   ├── audit.ts             # UTC+8 操作日誌記錄、Token 遮罩與 200 筆滾動清理
│   │   ├── telegram.ts          # Telegram Bot 推播與測試訊息服務
│   │   └── node-loader.ts       # 上游訂閱並行抓取 (6s 超時)、流量標頭彙總與篩選
│   ├── routes/
│   │   ├── admin.ts             # /logs、/tg-config、/tg-test 管理與審計路由
│   │   ├── favs.ts              # /favs、/save 短代碼防劫持與收藏 CRUD 路由
│   │   ├── argo.ts              # /argo/sh/*、/api/parse-argo、/api/argo-generate
│   │   └── sub.ts               # /sub 與短代碼 Token 防列舉校驗、Honk 快速通道路由
│   └── ui/
│       ├── index.ts             # 組合輸出完整響應式網頁介面
│       ├── styles.ts            # Dark Liquid Glass CSS 樣式表（含效能與無障礙降級）
│       ├── markup.ts            # 頁面結構、Argo/TG 說明彈窗與管理介面 DOM
│       └── script.ts            # 前端互動、隨機 Token 生成、Liquid Glass QR 彈窗與 API 腳本
├── scripts/
│   └── argo-converter.ts        # 本地 CLI Argo 互動式轉換工具
├── argo.sh                      # VPS Argo 隧道 2.0 一鍵安裝與自我修復通用腳本
├── Sing-Box_Rules.JSON          # GitHub 遠端 Sing-Box 混合 TUN 規則模板
├── Clash_Rules.YAML             # GitHub 遠端 Clash Meta (Mihomo) 規則模板
├── Honk_Rules.DAE               # GitHub 遠端 OpenWrt Honk / DAE 完整規則模板
├── wrangler.toml                # Cloudflare Workers 配置檔
└── .github/workflows/
    └── deploy.yml               # GitHub Actions 手動觸發部署工作流 (workflow_dispatch)
```

---

## ⚠️ 免責聲明

本專案僅供網路安全、分散式架構學習與技術交流使用，不提供任何代理伺服器或節點服務。請使用者自覺遵守當地法律法規，切勿用於任何非法用途。

````

## File: scripts/argo-converter.ts
````ts
// scripts/argo-converter.ts
import fs from 'fs';
import path from 'path';
import readline from 'readline';
import { Buffer } from 'buffer';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const question = (query: string): Promise<string> => {
  return new Promise((resolve) => rl.question(query, resolve));
};

interface VlessNode {
  originalLink: string;
  uuid: string;
  server: string;
  port: string;
  type: string;
  path: string;
  host: string;
  sni: string;
  name: string;
}

// 簡易 VLESS 連結解析器
function parseVlessLink(link: string): VlessNode | null {
  try {
    const urlStr = link.replace('vless://', 'http://');
    const url = new URL(urlStr);
    const params = url.searchParams;
    return {
      originalLink: link,
      uuid: url.username,
      server: url.hostname,
      port: url.port,
      type: params.get('type') || 'ws',
      path: params.get('path') || '/',
      host: params.get('host') || params.get('sni') || url.hostname,
      sni: params.get('sni') || url.hostname,
      name: decodeURIComponent(url.hash.slice(1)) || 'VLESS Node'
    };
  } catch {
    return null;
  }
}

// 獲取並解析訂閱
async function fetchAndParse(input: string): Promise<VlessNode[]> {
  let content = input.trim();
  if (input.startsWith('http')) {
    console.log('正在獲取網址內容...');
    try {
      const res = await fetch(input, {
        headers: { 'User-Agent': 'v2rayNG/1.8.5' }
      });
      if (!res.ok) throw new Error(`HTTP 狀態碼 ${res.status}`);
      content = await res.text();
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      console.log(`獲取訂閱失敗: ${msg}`);
      return [];
    }
  }

  // 嘗試 Base64 解碼
  let decoded = content;
  try {
    const cleaned = content.replace(/[\s\r\n]+/g, '');
    decoded = Buffer.from(cleaned, 'base64').toString('utf8');
  } catch {
    // 解碼失敗則視為純文字
  }

  const lines = decoded.split(/\r?\n/);
  const vlessNodes: VlessNode[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('vless://')) {
      const parsed = parseVlessLink(trimmed);
      if (parsed) vlessNodes.push(parsed);
    }
  }
  return vlessNodes;
}

// 生成 VPS 安裝腳本模板
function generateVpsScript(node: VlessNode, port: string, token: string, domain: string): string {
  return `#!/bin/bash
# Cloudflare Argo Tunnel 一鍵部署腳本 (由 cf-sub-converter 自動生成)
# 適用於已使用 mack-a v2ray-agent 部署之 Xray/Sing-box 環境

GREEN='\\033[0;32m'
RED='\\033[0;31m'
NC='\\033[0m'

echo -e "\${GREEN}=== 開始部署 Cloudflare Argo 隧道 ===\${NC}"

if [ "$EUID" -ne 0 ]; then
  echo -e "\${RED}錯誤: 請使用 root 權限執行此腳本！\${NC}"
  exit 1
fi

# 節點參數配置
VLESS_UUID="${node.uuid}"
VLESS_PATH="${node.path}"
VLESS_TYPE="${node.type}"
VLESS_PORT="${port}"
NODE_NAME="${node.name}"
TUNNEL_TOKEN="${token.trim()}"
CUSTOM_DOMAIN="${domain.trim()}"

# 下載安裝 cloudflared
if ! command -v cloudflared &> /dev/null; then
    echo "正在下載安裝 cloudflared..."
    curl -L https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -o /usr/local/bin/cloudflared
    chmod +x /usr/local/bin/cloudflared
    echo "cloudflared 安裝完成！"
else
    echo "cloudflared 已存在，跳過安裝。"
fi

# 判斷是否使用固定隧道
if [ -n "$TUNNEL_TOKEN" ]; then
    echo -e "\${GREEN}【固定隧道模式】正在配置服務...\${NC}"
    cloudflared service uninstall &> /dev/null
    cloudflared service install "$TUNNEL_TOKEN"
    systemctl daemon-reload
    systemctl enable cloudflared
    systemctl restart cloudflared
    
    echo -e "\${GREEN}部署成功！\${NC}"
    echo "請確保已在 Cloudflare Dashboard 中將網域 '$CUSTOM_DOMAIN' 指向本地 'http://localhost:$VLESS_PORT'"
    
    # 輸出用戶端連結
    FINAL_LINK="vless://$VLESS_UUID@$CUSTOM_DOMAIN:443?encryption=none&security=tls&type=$VLESS_TYPE&host=$CUSTOM_DOMAIN"
    if [ "$VLESS_TYPE" = "ws" ]; then
        FINAL_LINK="$FINAL_LINK&path=$(echo -n "$VLESS_PATH" | jq -s -R -r @uri 2>/dev/null || echo -n "$VLESS_PATH")"
    fi
    FINAL_LINK="$FINAL_LINK#Argo-$NODE_NAME"
    echo -e "\n\${GREEN}您的 Argo VLESS 訂閱連結為:\${NC}"
    echo -e "\${GREEN}$FINAL_LINK\${NC}\n"
else
    echo -e "\${GREEN}【臨時隧道模式】正在啟動 Quick Tunnel...\${NC}"
    systemctl stop cloudflared-argo &> /dev/null
    
    # 寫入 systemd 臨時隧道服務
    cat <<EOF > /etc/systemd/system/cloudflared-argo.service
[Unit]
Description=Cloudflare Argo Temporary Tunnel for VLESS
After=network.target

[Service]
Type=simple
User=root
ExecStart=/usr/local/bin/cloudflared tunnel --url http://127.0.0.1:$VLESS_PORT
Restart=always
RestartSec=5
StandardOutput=file:/var/log/cloudflared-argo.log
StandardError=file:/var/log/cloudflared-argo.log

[Install]
WantedBy=multi-user.target
EOF

    touch /var/log/cloudflared-argo.log
    systemctl daemon-reload
    systemctl enable cloudflared-argo
    systemctl start cloudflared-argo
    
    echo "正在等待 Cloudflare 分配臨時域名 (約需 10-15 秒)..."
    TEMP_DOMAIN=""
    for i in {1..15}; do
        sleep 1
        TEMP_DOMAIN=$(grep -oE 'https://[a-zA-Z0-9-]+\\.trycloudflare\\.com' /var/log/cloudflared-argo.log | head -n 1 | sed 's/https:\\/\\///')
        if [ -n "$TEMP_DOMAIN" ]; then
            break
        fi
    done
    
    if [ -n "$TEMP_DOMAIN" ]; then
        echo -e "\${GREEN}獲取域名成功: \$TEMP_DOMAIN\${NC}"
        FINAL_LINK="vless://$VLESS_UUID@\$TEMP_DOMAIN:443?encryption=none&security=tls&type=$VLESS_TYPE&host=\$TEMP_DOMAIN"
        if [ "$VLESS_TYPE" = "ws" ]; then
            FINAL_LINK="$FINAL_LINK&path=$(echo -n "$VLESS_PATH" | jq -s -R -r @uri 2>/dev/null || echo -n "$VLESS_PATH")"
        fi
        FINAL_LINK="$FINAL_LINK#Argo-Temp-$NODE_NAME"
        
        echo -e "\n\${GREEN}=== 部署成功 ===\${NC}"
        echo -e "原節點名稱: $NODE_NAME"
        echo -e "轉發連接埠: $VLESS_PORT"
        echo -e "您的臨時 Argo 節點 VLESS 連結為 (注意：VPS 重啟或重開服務後域名會刷新):"
        echo -e "\${GREEN}\$FINAL_LINK\${NC}\n"
    else
        echo -e "\${RED}錯誤: 獲取臨時域名超時！請執行 'cat /var/log/cloudflared-argo.log' 檢查日誌。\${NC}"
    fi
fi
`;
}

async function main() {
  console.log('==============================================');
  console.log('      VLESS -> Cloudflare Argo 轉換工具');
  console.log('==============================================');

  const input = await question('請輸入訂閱地址、多個 VLESS 節點、或儲存配置的訂閱網址:\n> ');
  if (!input.trim()) {
    console.log('輸入不能為空。');
    rl.close();
    return;
  }

  const nodes = await fetchAndParse(input);
  if (nodes.length === 0) {
    console.log('未找到任何有效的 VLESS 節點。');
    rl.close();
    return;
  }

  console.log(`\n成功解析出 ${nodes.length} 個 VLESS 節點:`);
  nodes.forEach((node, i) => {
    console.log(`  [${i + 1}] ${node.name} (${node.server}:${node.port}, 傳輸協定: ${node.type})`);
  });

  const select = await question('\n請選擇要複製並轉換的節點 (輸入數字並用逗號隔開，例如: 1,3 ；或輸入 all 代表全部):\n> ');
  let selectedNodes: VlessNode[] = [];
  if (select.trim().toLowerCase() === 'all') {
    selectedNodes = nodes;
  } else {
    const indices = select.split(',').map(s => parseInt(s.trim(), 10) - 1);
    selectedNodes = indices.map(idx => nodes[idx]).filter((n): n is VlessNode => Boolean(n));
  }

  if (selectedNodes.length === 0) {
    console.log('選擇無效，程式結束。');
    rl.close();
    return;
  }

  console.log(`\n已選擇 ${selectedNodes.length} 個節點進行轉換...`);

  // 本地連接埠設定
  const port = await question('\n1. 請輸入該 VLESS 節點在 VPS 上監聽的本地連接埠 (預設 8080，請與 mack-a 配置一致):\n> ') || '8080';

  // Argo Tunnel 授權設定
  console.log('\n2. 隧道設定（直接斷行即代表隨機生成臨時隧道）：');
  const token = await question('   請貼上您的 Cloudflare Tunnel Token (選填):\n   > ');

  let domain = '';
  if (token.trim()) {
    domain = await question('   請輸入該隧道綁定的自訂域名 (例如: vless.domain.com):\n   > ');
    if (!domain.trim()) {
      console.log('   錯誤: 固定隧道模式必須提供自訂域名。');
      rl.close();
      return;
    }
  }

  // 建立腳本存放目錄
  const outputDir = path.join(process.cwd(), 'argo_outputs');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir);
  }

  const generatedNodes: string[] = [];

  for (const node of selectedNodes) {
    // 保留原本節點
    generatedNodes.push(node.originalLink);

    // 生成並寫入一鍵 VPS 腳本
    const vpsScript = generateVpsScript(node, port, token, domain);
    const safeNodeName = node.name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_');
    const scriptPath = path.join(outputDir, `argo-install-${safeNodeName}.sh`);
    
    fs.writeFileSync(scriptPath, vpsScript, { encoding: 'utf8', mode: 0o755 });
    console.log(`\n[✓] 成功生成 VPS 安裝腳本: ${scriptPath}`);

    // 如果是固定隧道，可以直接在本地計算出新的 Argo 節點
    if (token.trim() && domain.trim()) {
      const argoLink = `vless://${node.uuid}@${domain.trim()}:443?encryption=none&security=tls&type=${node.type}&host=${domain.trim()}${node.type === 'ws' ? `&path=${encodeURIComponent(node.path)}` : ''}#Argo-${node.name}`;
      generatedNodes.push(argoLink);
      console.log(`    └─ 同步生成 Argo 節點連結: ${argoLink}`);
    } else {
      console.log(`    └─ 臨時隧道模式：節點連結需在 VPS 上執行腳本後動態輸出。`);
    }
  }

  // 如果有生成固定隧道的節點，將新舊節點整合寫入訂閱文件
  if (generatedNodes.length > selectedNodes.length) {
    const subPath = path.join(outputDir, 'argo_subscription.txt');
    fs.writeFileSync(subPath, generatedNodes.join('\n'), 'utf8');
    const base64Sub = Buffer.from(generatedNodes.join('\n')).toString('base64');
    fs.writeFileSync(path.join(outputDir, 'argo_subscription_base64.txt'), base64Sub, 'utf8');
    
    console.log(`\n[✓] 整合訂閱已生成（含原節點 + 新 Argo 節點）:`);
    console.log(`    - 明文列表: ${path.join(outputDir, 'argo_subscription.txt')}`);
    console.log(`    - Base64 格式: ${path.join(outputDir, 'argo_subscription_base64.txt')}`);
  }

  console.log('\n==============================================');
  console.log('部署說明：');
  console.log('1. 請將 argo_outputs 目錄內對應的 .sh 腳本上傳至您的 VPS。');
  console.log('2. 執行命令賦予執行權限並啟動：');
  console.log('   chmod +x argo-install-*.sh && ./argo-install-*.sh');
  console.log('==============================================');

  rl.close();
}

main();

````

## File: .github/workflows/combine-code.yml
````yml
name: Generate All Codebase to MD

on:
  push:
    branches:
      - main
    paths-ignore:
      - 'combined_project_code.md' # 避免此檔案自身更新引發無限循環
  workflow_dispatch: # 支援在 GitHub 網頁上手動觸發執行

permissions:
  contents: write

jobs:
  build:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Combine All Files into MD
        run: |
          OUT_FILE="combined_project_code.md"
          echo "# Complete Project Codebase" > "$OUT_FILE"
          echo "Generated on: $(date)" >> "$OUT_FILE"
          echo "" >> "$OUT_FILE"

          # 遍歷專案內的所有檔案，排除依賴、Git 歷史、打包產物及二進位檔案
          find . -type f \
            -not -path "*/node_modules/*" \
            -not -path "*/.git/*" \
            -not -path "*/dist/*" \
            -not -name "package-lock.json" \
            -not -name "yarn.lock" \
            -not -name "pnpm-lock.yaml" \
            -not -name "$OUT_FILE" \
            -not -name "*.png" \
            -not -name "*.jpg" \
            -not -name "*.jpeg" \
            -not -name "*.gif" \
            -not -name "*.ico" \
            -not -name "*.woff*" \
            -not -name "*.ttf" | while read -r file; do
              
              # 取得相對路徑與副檔名
              rel_path="${file#./}"
              ext="${file##*.}"
              
              # 如果無副檔名，清除變數避免格式混亂
              if [ "$ext" = "$rel_path" ]; then
                ext=""
              fi
              
              # 寫入檔案標題
              echo "## File: $rel_path" >> "$OUT_FILE"
              # 使用四個反單引號（````）包裹，防止內部程式碼的三個反單引號造成排版衝突
              echo "\`\`\`\`$ext" >> "$OUT_FILE"
              cat "$file" >> "$OUT_FILE"
              echo "" >> "$OUT_FILE"
              echo "\`\`\`\`" >> "$OUT_FILE"
              echo "" >> "$OUT_FILE"
          done

      - name: Commit and Push changes
        run: |
          git config --local user.email "github-actions[bot]@users.noreply.github.com"
          git config --local user.name "github-actions[bot]"
          git add combined_project_code.md
          
          if git diff --staged --quiet; then
            echo "No changes in codebase."
          else
            git commit -m "docs: auto-generate complete codebase [skip ci]"
            git push origin main
          fi

````

## File: .github/workflows/deploy.yml
````yml
# .github/workflows/deploy.yml
name: Deploy to Cloudflare Workers

on:
  # 僅保留手動執行按鈕（已關閉 push 自動部署，方便分批修改代碼後手動一次發布）
  workflow_dispatch:

jobs:
  deploy:
    runs-on: ubuntu-latest
    name: Deploy
    steps:
      - name: Checkout Repository
        uses: actions/checkout@v4

      # 已將 Node.js 環境升級至 Node 24 以消除棄用警告
      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 24

      # 替換成相容無鎖定檔的普通安裝
      - name: Install dependencies
        run: npm install --prefer-offline

      # 替換 KV ID
      - name: Inject KV ID from Secrets
        run: |
          sed -i 's/KV_ID_PLACEHOLDER/${{ secrets.CF_KV_ID }}/g' wrangler.toml

      # 部署步驟
      - name: Deploy
        uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CF_API_TOKEN }}
          accountId: ${{ secrets.CF_ACCOUNT_ID }}

````

## File: wrangler.toml
````toml
name = "my-sub-converter"
main = "src/index.ts"
compatibility_date = "2024-04-01"

[placement]
mode = "smart"

[[kv_namespaces]]
binding = "SUB_CACHE"
id = "KV_ID_PLACEHOLDER"

[vars]
# 💥 私密管理密碼（選填）：設定後將保護「已儲存的配置」管理區域，避免他人檢視或竄改
# PAGE_PASSWORD = "your_secret_password"

````

