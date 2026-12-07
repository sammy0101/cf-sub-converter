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
