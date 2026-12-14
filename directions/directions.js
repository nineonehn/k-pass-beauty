/*!
 * K-Pass Beauty — 지하철 출구 → 매장 입구 인터랙티브 길찾기 (시제품 v0.9.2-preview, 2026-12-14)
 * 의존성 0: Three.js·CDN·웹폰트·이미지 없이 Canvas 2D 아이소메트릭으로 그린다.
 *   KPassDirections.mount(el, {shop:'heum'|'mybom', lang:'en'|'ja'|'zh-Hant'|'zh-Hans', tabs:false, step:0})
 * 데이터 출처는 파일 끝 VENUE 주석과 README.md에 남겼다. 모르는 값은 넣지 않았다.
 */
(function (global) {
  'use strict';

  var LANGS = ['en', 'ja', 'zh-Hant', 'zh-Hans'];

  /* ══════════════════════════════════════════════════════════════════════
     1. 화면 문구 (4개 언어)
     ══════════════════════════════════════════════════════════════════════ */
  var UI = {
    en: {
      back: 'Back', next: 'Next', finish: 'Open in maps',
      step: 'Step {n} of {m}', you: 'You are here', swipe: 'Swipe to step through',
      maps_google: 'Google Maps', maps_naver: 'Naver Map',
      keys: 'Route & landmarks:'
    },
    ja: {
      back: '戻る', next: '次へ', finish: '地図を開く',
      step: '{m}ステップ中 {n}', you: '現在地', swipe: '左右にスワイプで切り替え',
      maps_google: 'Google マップ', maps_naver: 'Naver マップ',
      keys: '経路・目印の出典：'
    },
    'zh-Hant': {
      back: '上一步', next: '下一步', finish: '開啟地圖',
      step: '第 {n} 步／共 {m} 步', you: '你的位置', swipe: '左右滑動切換',
      maps_google: 'Google 地圖', maps_naver: 'Naver 地圖',
      keys: '路線與地標來源：'
    },
    'zh-Hans': {
      back: '上一步', next: '下一步', finish: '打开地图',
      step: '第 {n} 步／共 {m} 步', you: '你的位置', swipe: '左右滑动切换',
      maps_google: 'Google 地图', maps_naver: 'Naver 地图',
      keys: '路线与地标来源：'
    }
  };

  /* ══════════════════════════════════════════════════════════════════════
     2. 매장 데이터 — 지도·원장에서 확인한 값만 넣는다
     ──────────────────────────────────────────────────────────────────────
     heum  · 스파 헤움(강남 역삼). 주소 언주로 311 로즈1타워 B1 102호(구글 place_id 확인).
             한티역 7번출구 673m(네이버 표기) / 카카오 도보 경로 0.7km·11분 실측.
             입구 안내: 매장이 네이버 플레이스에 직접 올린 문장 + 방문 블로그 공통 지적
             (B1 간판 'GOLF STUDIO', 문 열고 오른쪽) — 매장 재확인 전.
     mybom · 나의봄헤어(MY SPRING, HAIR). 강남대로146길 7 1층 103호(구글 확인).
             신사역 3번출구 → 카카오 도보 0.1km·3분 실측(/book 표기 '2–3분').
     ══════════════════════════════════════════════════════════════════════ */
  var VENUE = {
    heum: {
      key: 'heum',
      name: { en: 'Spa Heum', ja: 'スパ・ヘウム', 'zh-Hant': 'SPA HEUM', 'zh-Hans': 'SPA HEUM' },
      short: { en: 'Spa Heum', ja: 'スパ・ヘウム', 'zh-Hant': 'SPA HEUM', 'zh-Hans': 'SPA HEUM' },
      kr: '스파 헤움',
      badge: {
        en: 'Spa Heum · Yeoksam, Gangnam',
        ja: 'スパ・ヘウム · 江南ヨクサム',
        'zh-Hant': 'SPA HEUM · 江南驛三',
        'zh-Hans': 'SPA HEUM · 江南驿三'
      },
      station: {
        en: 'Hanti Stn · Exit 7', ja: 'ハンティ駅 7番出口',
        'zh-Hant': '漢堤站 7 號出口', 'zh-Hans': '汉堤站 7 号出口'
      },
      line: {
        en: 'Suin–Bundang Line', ja: '水仁・盆唐線',
        'zh-Hant': '水仁・盆唐線', 'zh-Hans': '水仁・盆唐线'
      },
      total: {
        en: '673 m · about 10 min on foot', ja: '673m・徒歩約10分',
        'zh-Hant': '673 公尺・步行約 10 分鐘', 'zh-Hans': '673 米・步行约 10 分钟'
      },
      geo: [37.49522, 127.0455735],
      placeId: 'ChIJufbQAxynfDUREw3CfxHmgl4',
      exitGeo: [37.496044, 127.051494],
      naver: 'https://map.naver.com/p/search/' + encodeURIComponent('스파 헤움 언주로 311'),
      steps: [
        {
          cam: { x: 561, y: 40, z: 0, zoom: 1.15 },
          t: {
            en: 'Come up at Exit 7', ja: '7番出口に出る',
            'zh-Hant': '從 7 號出口上來', 'zh-Hans': '从 7 号出口上来'
          },
          b: {
            en: 'Hanti Station, Exit 7 (Suin–Bundang Line). Once you are at street level, keep along the wide road — Dogok-ro. The walk is a little under 700 m, about 10 minutes.',
            ja: 'ハンティ駅 7番出口（水仁・盆唐線）。地上に出たら、大きな通り（トゴクロ）沿いに進みます。約700m、徒歩10分ほどです。',
            'zh-Hant': '漢堤站 7 號出口（水仁・盆唐線）。回到地面後，沿大馬路（道谷路）前進，全程約 700 公尺、步行 10 分鐘左右。',
            'zh-Hans': '汉堤站 7 号出口（水仁・盆唐线）。回到地面后，沿大马路（道谷路）前进，全程约 700 米、步行 10 分钟左右。'
          }
        },
        {
          cam: { x: 296, y: 36, z: 0, zoom: 0.55 },
          t: {
            en: 'Walk straight — about 450 m', ja: 'まっすぐ約450m',
            'zh-Hant': '直走約 450 公尺', 'zh-Hans': '直走约 450 米'
          },
          b: {
            en: 'Follow Dogok-ro west for about 450 m, roughly seven minutes. Nothing to decide until the big crossroads — just keep going.',
            ja: 'トゴクロを西へ約450m（徒歩7分ほど）。大きな交差点までは道なりに進むだけです。',
            'zh-Hant': '沿道谷路往西約 450 公尺（步行約 7 分鐘），一路直走就好，到大的路口前不需要做任何選擇。',
            'zh-Hans': '沿道谷路往西约 450 米（步行约 7 分钟），一路直走就好，到大的路口前不需要做任何选择。'
          }
        },
        {
          cam: { x: 66, y: 20, z: 0, zoom: 1.3 },
          t: {
            en: 'Cross at the crossroads', ja: '交差点を渡って右折',
            'zh-Hant': '在路口過馬路後右轉', 'zh-Hans': '在路口过马路后右转'
          },
          b: {
            en: 'At the Gangnam Severance crossroads, cross Eonju-ro on the crosswalk, then turn right — north — up Eonju-ro. The tower is on the far side.',
            ja: 'カンナム・セブランス交差点で横断歩道を渡り、オンジュロ（彦州路）を右折して北へ。タワーは渡った側にあります。',
            'zh-Hant': '到江南 Severance 路口，走斑馬線跨越彦州路，然後右轉往北。大樓就在過馬路的那一側。',
            'zh-Hans': '到江南 Severance 路口，走斑马线跨越彦州路，然后右转往北。大楼就在过马路的那一侧。'
          }
        },
        {
          cam: { x: 40, y: 102, z: 0, zoom: 1.22 },
          t: {
            en: 'Rose 1 Tower — the door is on your left', ja: 'ローズ1タワー・入口は左側',
            'zh-Hant': 'Rose 1 Tower，入口在左側', 'zh-Hans': 'Rose 1 Tower，入口在左侧'
          },
          b: {
            en: 'About 160 m up Eonju-ro, Rose 1 Tower is on your left. The shop\'s own directions: pass the <b>더 뭉티기</b> restaurant, then take the stairs down beside the <b>fruit shop</b>. If stairs are hard, walk a little further — the entrance with the lift is behind the <b>valet stand</b>.',
            ja: 'オンジュロを約160m進むと左側がローズ1タワー。お店の案内どおり、<b>더 뭉티기（ト・ムンティギ）</b>の店の横を入り、<b>果物屋</b>の脇の階段を下ります。階段が難しい場合はもう少し奥へ。<b>バレット台</b>の裏にエレベーター入口があります。',
            'zh-Hant': '沿彦州路再走約 160 公尺，左側就是 Rose 1 Tower。依店家說明：走過 <b>더 뭉티기</b> 餐廳旁的小巷，<b>水果店</b>旁有往下的樓梯。若不方便走樓梯，再往裡走一點，<b>代客泊車台</b>後方有電梯入口。',
            'zh-Hans': '沿彦州路再走约 160 米，左侧就是 Rose 1 Tower。依店家说明：走过 <b>더 뭉티기</b> 餐厅旁的小巷，<b>水果店</b>旁有往下的楼梯。若不方便走楼梯，再往里走一点，<b>代客泊车台</b>后方有电梯入口。'
          }
        },
        {
          cam: { x: 34, y: 124, z: -2.6, zoom: 2.25 },
          t: {
            en: 'Down to B1 · Room 102', ja: '地下1階・102号', 'zh-Hant': '地下 1 樓・102 號', 'zh-Hans': '地下一层・102 号'
          },
          b: {
            en: 'The basement sign reads <b>GOLF STUDIO</b> — that is the right door, not a wrong turn. Open it, turn right, and Room 102 is the spa. Give your booking name at the desk.',
            ja: '地下入口の看板は「<b>GOLF STUDIO</b>」。ここで合っています。ドアを開けて右へ曲がると102号（スパ・ヘウム）です。受付で予約名を伝えてください。',
            'zh-Hant': '地下入口招牌寫著「<b>GOLF STUDIO</b>」——就是這裡，沒有走錯。開門後右轉，102 號即為 SPA HEUM。到櫃檯告知預約姓名即可。',
            'zh-Hans': '地下入口招牌写着「<b>GOLF STUDIO</b>」——就是这里，没有走错。开门后右转，102 号即 SPA HEUM。到柜台告知预约姓名即可。'
          }
        }
      ],
      src: {
        en: 'Walk route: Kakao Map (0.7 km, 11 min). Exit and 673 m: the shop\'s Naver listing. Entrance tips: the shop\'s Naver listing and visitor reports — <b>not yet re-confirmed with the venue</b>.',
        ja: '経路：カカオマップ（0.7km・11分）。出口と673mは店のネイバープレイス表記。入口の案内は店のネイバー掲載と来店者の記録によるもので、<b>店への再確認は未了</b>です。',
        'zh-Hant': '路線：Kakao Map（0.7 公里、11 分鐘）。出口與 673 公尺依店家 Naver 地標頁。入口說明來自店家 Naver 說明與訪客紀錄，<b>尚未與店家再次確認</b>。',
        'zh-Hans': '路线：Kakao Map（0.7 公里、11 分钟）。出口与 673 米依店家 Naver 地点页。入口说明来自店家 Naver 说明与访客记录，<b>尚未与店家再次确认</b>。'
      }
    },

    mybom: {
      key: 'mybom',
      name: { en: 'MY SPRING, HAIR', ja: 'MY SPRING, HAIR', 'zh-Hant': 'MY SPRING, HAIR', 'zh-Hans': 'MY SPRING, HAIR' },
      short: { en: 'MY SPRING', ja: 'MY SPRING', 'zh-Hant': 'MY SPRING', 'zh-Hans': 'MY SPRING' },
      kr: '나의봄헤어',
      badge: {
        en: 'MY SPRING, HAIR · Sinsa, Gangnam',
        ja: 'MY SPRING, HAIR · 江南シンサ',
        'zh-Hant': 'MY SPRING, HAIR · 江南新沙',
        'zh-Hans': 'MY SPRING, HAIR · 江南新沙'
      },
      station: {
        en: 'Sinsa Stn · Exit 3', ja: '新沙駅 3番出口',
        'zh-Hant': '新沙站 3 號出口', 'zh-Hans': '新沙站 3 号出口'
      },
      line: {
        en: 'Line 3 · Shinbundang Line', ja: '3号線・新盆唐線',
        'zh-Hant': '3 號線・新盆唐線', 'zh-Hans': '3 号线・新盆唐线'
      },
      total: {
        en: '140 m · about 3 min on foot', ja: '140m・徒歩約3分',
        'zh-Hant': '140 公尺・步行約 3 分鐘', 'zh-Hans': '140 米・步行约 3 分钟'
      },
      geo: [37.5148038, 127.0207952],
      placeId: 'ChIJL2Lt9OijfDURt0DWf_Zkf64',
      exitGeo: [37.515287, 127.02012],
      naver: 'https://map.naver.com/p/entry/place/1095517776',
      steps: [
        {
          cam: { x: 168, y: 98, z: 0, zoom: 2.0 },
          t: {
            en: 'Come up at Exit 3', ja: '3番出口に出る',
            'zh-Hant': '從 3 號出口上來', 'zh-Hans': '从 3 号出口上来'
          },
          b: {
            en: 'Sinsa Station, Exit 3 (Line 3 · Shinbundang Line). The salon is 140 m away — about three minutes, no taxi needed.',
            ja: '新沙駅 3番出口（3号線・新盆唐線）。サロンまで140m・徒歩3分ほどで、タクシーは要りません。',
            'zh-Hant': '新沙站 3 號出口（3 號線・新盆唐線）。沙龍距離 140 公尺、步行約 3 分鐘，不需要叫車。',
            'zh-Hans': '新沙站 3 号出口（3 号线・新盆唐线）。沙龙距离 140 米、步行约 3 分钟，不需要叫车。'
          }
        },
        {
          cam: { x: 158, y: 60, z: 0, zoom: 1.9 },
          t: {
            en: 'Walk down about 80 m', ja: '約80mまっすぐ',
            'zh-Hant': '直走約 80 公尺', 'zh-Hans': '直走约 80 米'
          },
          b: {
            en: 'Head down Gangnam-daero for about 80 m — one minute. Keep the road on your left; the side street comes up on your right.',
            ja: 'カンナム大路を約80m（1分ほど）進みます。大通りを左に見ながら、細い道は右側に来ます。',
            'zh-Hant': '沿江南大路往下走約 80 公尺（約 1 分鐘）。大馬路在左手邊，巷子會在右側出現。',
            'zh-Hans': '沿江南大路往下走约 80 米（约 1 分钟）。大马路在左手边，巷子会在右侧出现。'
          }
        },
        {
          cam: { x: 200, y: 20, z: 0, zoom: 1.62 },
          t: {
            en: 'Turn left into the side street', ja: '細い道を左折',
            'zh-Hant': '左轉進巷子', 'zh-Hans': '左转进巷子'
          },
          b: {
            en: 'Turn left into Gangnam-daero 146-gil and walk about 60 m. It is a quiet one-block street of small shops.',
            ja: 'カンナム大路146ギルへ左折し、約60m進みます。小さな店が並ぶ静かな一本道です。',
            'zh-Hant': '左轉進江南大路146街，再走約 60 公尺。這是一條安靜的小街，兩旁是小店。',
            'zh-Hans': '左转进江南大路146街，再走约 60 米。这是一条安静的小街，两旁是小店。'
          }
        },
        {
          cam: { x: 220, y: 26, z: 0, zoom: 2.0 },
          t: {
            en: '1st floor · Room 103', ja: '1階・103号', 'zh-Hant': '1 樓・103 號', 'zh-Hans': '1 楼・103 号'
          },
          b: {
            en: 'The salon is on the first floor — Room 103, signed <b>나의봄헤어</b>. It is a one-chair 1:1 salon, and the stylist speaks English.',
            ja: '1階の103号、看板は「<b>나의봄헤어</b>」。1対1のプライベートサロンで、英語で対応してもらえます。',
            'zh-Hant': '1 樓 103 號，招牌是「<b>나의봄헤어</b>」。一對一私人沙龍，設計師可用英文溝通。',
            'zh-Hans': '1 楼 103 号，招牌是「<b>나의봄헤어</b>」。一对一个人沙龙，设计师可用英文沟通。'
          }
        }
      ],
      src: {
        en: 'Walk route: Kakao Map (0.14 km, 3 min). Address and floor: the shop\'s Google listing. /book says “2–3 min from Sinsa Station”.',
        ja: '経路：カカオマップ（0.14km・3分）。住所と階数は店の Google 掲載。／book では「新沙駅から2〜3分」と表記。',
        'zh-Hant': '路線：Kakao Map（0.14 公里、3 分鐘）。地址與樓層依店家 Google 地標頁；/book 標示「新沙站步行 2–3 分鐘」。',
        'zh-Hans': '路线：Kakao Map（0.14 公里、3 分钟）。地址与楼层依店家 Google 地点页；/book 标示「新沙站步行 2–3 分钟」。'
      }
    }
  };

  /* ══════════════════════════════════════════════════════════════════════
     3. 장면 — 좌표는 m, x=동, y=북, z=높이. 카메라는 남쪽에서 북쪽을 본다
        (남쪽=화면 아래, 북쪽=화면 위·오른쪽으로 살짝 기움).
        건물은 도로 북측에 두어 경로를 가리지 않게 하고, 경로선은 항상 맨 위에 얹는다.
     ══════════════════════════════════════════════════════════════════════ */
  var PAL = {
    sand:  { t: '#F6F2E6', s: '#EFE9D8', e: '#E2DBC8' },
    white: { t: '#FBFAF4', s: '#F3F1E7', e: '#E6E3D6' },
    sage:  { t: '#EAF0E9', s: '#E0E9E0', e: '#CFDCCF' },
    clay:  { t: '#F7EDE6', s: '#F1E3DA', e: '#E3D2C6' },
    stone: { t: '#F2F2EE', s: '#EAEAE4', e: '#DCDCD5' }
  };

  var SCENE = {
    heum: {
      ground: { x0: -700, y0: -700, x1: 1100, y1: 700 },
      roads: [
        { x0: -150, y0: -22, x1: 690, y1: 20 },   /* 도곡로 (동–서) */
        { x0: 44, y0: -110, x1: 84, y1: 320 }     /* 언주로 (남–북) */
      ],
      walks: [
        { x0: -150, y0: 20, x1: 690, y1: 37 },    /* 도곡로 북측 보도 */
        { x0: 26, y0: 20, x1: 44, y1: 320 },      /* 언주로 서측 보도 */
        { x0: 84, y0: -110, x1: 100, y1: 320 },   /* 언주로 동측 보도 */
        { x0: -150, y0: -38, x1: 690, y1: -22 }   /* 도곡로 남측 보도 */
      ],
      crosswalk: { x0: 44, y0: 22, x1: 84, y1: 35 },
      route: [
        [561, 47], [561, 34], [98, 34], [88, 30], [40, 30], [36, 38], [36, 118], [32, 128]
      ],
      nodes: [
        { at: [561, 45], kind: 'station' },
        { at: [330, 31], kind: 'walk' },
        { at: [63, 29], kind: 'turn' },
        { at: [36, 94], kind: 'walk' },
        { at: [33, 124], kind: 'dest' }
      ],
      buildings: [
        { x: -58, y: 62, w: 84, d: 152, h: 24, c: 'white', label: 'Rose 1 Tower', sub: '로즈1타워' },
        { x: 112, y: 48, w: 74, d: 88, h: 14, c: 'sand' },
        { x: 112, y: 158, w: 92, d: 108, h: 19, c: 'stone' },
        { x: 212, y: 48, w: 58, d: 70, h: 11, c: 'clay' },
        { x: 282, y: 48, w: 80, d: 92, h: 16, c: 'sand' },
        { x: 376, y: 48, w: 74, d: 104, h: 20, c: 'stone' },
        { x: 464, y: 48, w: 70, d: 84, h: 12, c: 'sage' },
        { x: 550, y: 48, w: 86, d: 94, h: 17, c: 'sand' },
        { x: 62, y: -104, w: 92, d: 56, h: 6, c: 'stone' },
        { x: 170, y: -104, w: 108, d: 56, h: 8, c: 'sand' },
        { x: 296, y: -104, w: 88, d: 56, h: 5, c: 'clay' },
        { x: 62, y: -186, w: 110, d: 62, h: 4, c: 'clay' },
        { x: 196, y: -186, w: 96, d: 62, h: 6, c: 'stone' },
        { x: 318, y: -186, w: 120, d: 62, h: 5, c: 'sand' },
        { x: 464, y: -186, w: 96, d: 62, h: 4, c: 'clay' },
        { x: 584, y: -186, w: 110, d: 62, h: 6, c: 'stone' },
        { x: -110, y: -186, w: 140, d: 62, h: 5, c: 'sand' },
        { x: -146, y: 48, w: 80, d: 92, h: 13, c: 'stone' },
        { x: -146, y: 168, w: 84, d: 108, h: 18, c: 'sand' },
        { x: 210, y: 168, w: 92, d: 118, h: 14, c: 'clay' }
      ],
      trees: [
        [104, 42], [166, 42], [230, 42], [294, 42], [358, 42], [422, 42], [486, 42], [550, 42], [614, 42],
        [60, 44], [60, 120], [60, 200], [60, 280],
        [96, -30], [160, -30], [224, -30], [288, -30], [352, -30], [416, -30], [480, -30], [544, -30],
        [104, 146], [186, 146], [104, 276], [286, 276]
      ],
      props: [
        { kind: 'shopfront', x: 26, y: 70, len: 26, from: 3, sx: -10, dy: -20,
          label: { en: '더 뭉티기', ja: '더 뭉티기', 'zh-Hant': '더 뭉티기', 'zh-Hans': '더 뭉티기' } },
        { kind: 'shopfront', x: 26, y: 100, len: 14, from: 3, sx: -10, dy: 14,
          label: { en: 'Fruit shop · ↓ B1', ja: '果物屋 · ↓ B1', 'zh-Hant': '水果店 · ↓ B1', 'zh-Hans': '水果店 · ↓ B1' } },
        { kind: 'stairs', x: 26, y: 116, from: 3 },
        { kind: 'booth', x: 34, y: 166, from: 3, dy: -12,
          label: { en: 'Valet stand', ja: 'バレット台', 'zh-Hant': '代客泊車台', 'zh-Hans': '代客泊车台' } },
        { kind: 'lift', x: 26, y: 182, from: 3, dx: 30, dy: 26,
          label: { en: 'LIFT', ja: 'エレベーター', 'zh-Hant': '電梯', 'zh-Hans': '电梯' } }
      ],
      station: { x: 561, y: 45 },
      section: { on: true }
    },

    mybom: {
      ground: { x0: -700, y0: -700, x1: 1100, y1: 700 },
      roads: [
        { x0: 96, y0: -120, x1: 142, y1: 196 },   /* 강남대로 (남–북) */
        { x0: 142, y0: 4, x1: 344, y1: 24 }       /* 강남대로146길 (서–동) */
      ],
      walks: [
        { x0: 142, y0: -120, x1: 160, y1: 196 },
        { x0: 84, y0: -120, x1: 96, y1: 196 },
        { x0: 142, y0: 24, x1: 344, y1: 32 },
        { x0: 142, y0: -3, x1: 344, y1: 4 }
      ],
      crosswalk: { x0: 142, y0: 30, x1: 160, y1: 40 },
      route: [
        [168, 100], [158, 96], [158, 27], [168, 27], [220, 27], [223, 34]
      ],
      nodes: [
        { at: [168, 98], kind: 'station' },
        { at: [158, 58], kind: 'walk' },
        { at: [186, 27], kind: 'turn' },
        { at: [222, 33], kind: 'dest' }
      ],
      buildings: [
        { x: 196, y: 34, w: 92, d: 66, h: 11, c: 'white', label: '나의봄헤어', sub: '1F · 103' },
        { x: 292, y: 34, w: 52, d: 66, h: 15, c: 'sand' },
        { x: 150, y: 34, w: 42, d: 66, h: 8, c: 'clay' },
        { x: 196, y: 104, w: 148, d: 74, h: 14, c: 'sage' },
        { x: 152, y: -66, w: 86, d: 38, h: 5, c: 'stone' },
        { x: 262, y: -66, w: 80, d: 38, h: 7, c: 'sand' },
        { x: 150, y: -140, w: 100, d: 50, h: 4, c: 'clay' },
        { x: 268, y: -140, w: 74, d: 50, h: 6, c: 'stone' },
        { x: -38, y: -100, w: 122, d: 170, h: 21, c: 'stone' },
        { x: 60, y: 60, w: 22, d: 60, h: 8, c: 'clay' }
      ],
      trees: [
        [148, -40], [148, -86], [148, 44], [148, 88], [148, 130],
        [90, -60], [90, -10], [90, 44], [90, 96],
        [176, 28], [204, 28], [262, 28], [318, 28],
        [168, -34], [200, -34], [240, -34], [280, -34], [320, -34]
      ],
      props: [
        { kind: 'door', x: 224, y: 34, from: 2 }
      ],
      station: { x: 168, y: 98 }
    }
  };

  /* ══════════════════════════════════════════════════════════════════════
     4. 렌더러
     ══════════════════════════════════════════════════════════════════════ */
  var SHX = 0.55, SHY = 0.60;   /* 북쪽 1m → 화면 오른쪽 0.55 · 위로 0.60 */
  var FONT = '"Noto Sans KR","Noto Sans CJK KR","Noto Sans JP","Noto Sans CJK JP","PingFang TC","PingFang SC",-apple-system,BlinkMacSystemFont,"Segoe UI","Liberation Sans","DejaVu Sans",Arial,sans-serif';

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function Renderer(canvas, venue, scene, getLang) {
    var ctx = canvas.getContext('2d');
    var W = 0, H = 0, dpr = 1;
    var cam = { fx: 0, fy: 0, fz: 0, zoom: 1, tx: 0, ty: 0, tz: 0, tzoom: 1 };
    var state = { step: 0, t: 0, reduced: false };
    var raf = null, last = 0;

    function T(key) { var u = UI[getLang()] || UI.en; return u[key] || UI.en[key] || key; }

    function resize() {
      dpr = Math.min(global.devicePixelRatio || 1, 2.5);
      var r = canvas.getBoundingClientRect();
      W = Math.max(240, Math.round(r.width));
      H = Math.max(180, Math.round(r.height));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }

    function iso(x, y, z) { return [x + y * SHX, -y * SHY - (z || 0)]; }
    function sx(p) {
      var i = iso(p[0] - cam.fx, p[1] - cam.fy, (p[2] || 0) - cam.fz);
      return [W * 0.5 + i[0] * cam.zoom, H * 0.62 + i[1] * cam.zoom];
    }
    function sxy(x, y, z) { return sx([x, y, z]); }

    function poly(pts, fill, stroke, lw) {
      if (pts.length < 3) return;
      ctx.beginPath();
      var p = sx(pts[0]); ctx.moveTo(p[0], p[1]);
      for (var i = 1; i < pts.length; i++) { p = sx(pts[i]); ctx.lineTo(p[0], p[1]); }
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
    }
    function quad(x0, y0, x1, y1, z, fill, stroke, lw) {
      poly([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], fill, stroke, lw);
    }
    function line(pts, color, w, dash, offset) {
      ctx.save();
      ctx.beginPath();
      var p = sx(pts[0]); ctx.moveTo(p[0], p[1]);
      for (var i = 1; i < pts.length; i++) { p = sx(pts[i]); ctx.lineTo(p[0], p[1]); }
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (dash) { ctx.setLineDash(dash); ctx.lineDashOffset = offset || 0; }
      ctx.stroke(); ctx.restore();
    }
    function onScreen(x, y, pad) {
      pad = pad == null ? 26 : pad;
      return x > -pad && x < W + pad && y > -pad && y < H + pad;
    }
    function text(str, x, y, o) {
      o = o || {};
      if (o.cull !== false && !onScreen(x, y, o.size ? o.size * 3 : 30)) return;
      ctx.save();
      ctx.font = (o.weight || 750) + ' ' + (o.size || 11) + 'px ' + FONT;
      ctx.textAlign = o.align || 'center';
      ctx.textBaseline = o.baseline || 'middle';
      if (o.align === 'left') x = Math.min(x, W - ctx.measureText(str).width - 6);
      else x = clamp(x, ctx.measureText(str).width / 2 + 6, W - ctx.measureText(str).width / 2 - 6);
      if (o.halo !== false) {
        ctx.lineWidth = o.haloW || 3.6; ctx.strokeStyle = o.halo || 'rgba(255,255,255,.94)';
        ctx.lineJoin = 'round'; ctx.strokeText(str, x, y);
      }
      ctx.fillStyle = o.color || '#17181A'; ctx.fillText(str, x, y);
      ctx.restore();
    }
    function roundRect(x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }
    function pill(str, x, y, o) {
      o = o || {};
      var size = o.size || 10.5;
      if (o.cull !== false && !onScreen(x, y, 40)) return;
      ctx.save();
      ctx.font = (o.weight || 750) + ' ' + size + 'px ' + FONT;
      var padX = o.padX || 12, h = o.h || 18;
      var w = ctx.measureText(str).width + padX;
      x = clamp(x, w / 2 + 6, W - w / 2 - 6);
      y = clamp(y, h / 2 + 4, H - h / 2 - 4);
      var bx = x - w / 2, by = y - h / 2;
      roundRect(bx, by, w, h, h / 2);
      ctx.fillStyle = o.bg || 'rgba(255,255,255,.95)'; ctx.fill();
      if (o.line) { ctx.strokeStyle = o.line; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.fillStyle = o.color || '#33373C';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(str, x, y + 0.5);
      ctx.restore();
    }

    /* ── 바탕 ── */
    function sky() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#FBF9F2');
      g.addColorStop(0.55, '#F4F1E7');
      g.addColorStop(1, '#ECE8DC');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }

    function ground() {
      var g = scene.ground;
      ctx.save();
      ctx.shadowColor = 'rgba(70,66,55,.13)';
      ctx.shadowBlur = 22 * cam.zoom; ctx.shadowOffsetY = 7;
      quad(g.x0, g.y0, g.x1, g.y1, 0, '#F0EDE2');
      ctx.restore();
      quad(g.x0, g.y0, g.x1, g.y1, 0, null, 'rgba(198,193,178,.5)', 1);
    }

    function roads() {
      scene.roads.forEach(function (r) { quad(r.x0, r.y0, r.x1, r.y1, 0, '#D8D5CB'); });
      scene.walks.forEach(function (r) { quad(r.x0, r.y0, r.x1, r.y1, 0, '#E9E6DB'); });
      scene.roads.forEach(function (r) {
        var w = r.x1 - r.x0, d = r.y1 - r.y0, lw = clamp(cam.zoom * 1.6, 1, 2.4);
        if (w > d) {
          var cy = (r.y0 + r.y1) / 2;
          for (var x = r.x0 + 10; x < r.x1 - 10; x += 20) line([[x, cy, 0], [x + 8, cy, 0]], 'rgba(255,255,255,.8)', lw);
        } else {
          var cxx = (r.x0 + r.x1) / 2;
          for (var y = r.y0 + 10; y < r.y1 - 10; y += 20) line([[cxx, y, 0], [cxx, y + 8, 0]], 'rgba(255,255,255,.8)', lw);
        }
      });
      if (scene.crosswalk) {
        var c = scene.crosswalk, n = 7, step = (c.x1 - c.x0) / (n * 2 - 1);
        for (var i = 0; i < n; i++) {
          var x0 = c.x0 + i * step * 2;
          quad(x0, c.y0 + 1, x0 + step, c.y1 - 1, 0, 'rgba(255,255,255,.9)');
        }
      }
    }

    /* ── 건물 ── */
    function building(b) {
      var c = PAL[b.c] || PAL.sand;
      var x0 = b.x, y0 = b.y, x1 = b.x + b.w, y1 = b.y + b.d, h = b.h;
      var k = clamp(cam.zoom, 0.5, 3);
      /* 바닥 그림자 */
      var sh = sxy(x0 + 4, y0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(sh[0] + b.w * k * 0.42, sh[1] + 2, Math.max(6, b.w * k * 0.55), Math.max(3, b.d * k * 0.16), -0.32, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(80,76,64,.10)'; ctx.fill();
      ctx.restore();
      /* 남쪽 면(정면) */
      poly([[x0, y0, h], [x1, y0, h], [x1, y0, 0], [x0, y0, 0]], c.s);
      /* 동쪽 면 */
      poly([[x1, y0, h], [x1, y1, h], [x1, y1, 0], [x1, y0, 0]], c.e);
      /* 지붕 */
      poly([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]], c.t);
      /* 창문 — 정면 */
      if (b.h >= 11) {
        var rows = Math.max(2, Math.round(b.h / 5.5)), cols = Math.max(2, Math.round(b.w / 13));
        for (var r = 0; r < rows; r++) {
          for (var m = 0; m < cols; m++) {
            var z0 = 2.4 + r * (b.h - 4) / rows, z1 = z0 + (b.h - 4) / rows * 0.42;
            var xx0 = x0 + 3 + m * (b.w - 6) / cols, xx1 = xx0 + (b.w - 6) / cols * 0.5;
            poly([[xx0, y0, z1], [xx1, y0, z1], [xx1, y0, z0], [xx0, y0, z0]], 'rgba(255,255,255,.5)');
          }
        }
      }
      /* 옥상 라인 */
      poly([[x0, y0, h], [x1, y0, h], [x1, y1, h], [x0, y1, h]], null, 'rgba(170,164,148,.35)', 1);
      if (b.label) {
        var p = sxy((x0 + x1) / 2, (y0 + y1) / 2, h);
        pill(b.label, p[0], p[1] - 13, { bg: 'rgba(255,255,255,.97)', color: '#17181A', line: 'rgba(226,222,210,.95)', size: 10.5 });
        if (b.sub) text(b.sub, p[0], p[1] + 2, { size: 9.2, color: '#6B6F66' });
      }
    }

    function tree(x, y) {
      var h = 5 + ((x * 7 + y * 13) % 4);
      var k = Math.sqrt(clamp(cam.zoom, 0.5, 2.6));
      var p = sxy(x, y, 0), top = sxy(x, y, h);
      ctx.save();
      ctx.beginPath(); ctx.ellipse(p[0], p[1] + 1, 3.4 * k, 1.5 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(80,76,64,.12)'; ctx.fill();
      var g = ctx.createLinearGradient(p[0], top[1], p[0], p[1]);
      g.addColorStop(0, '#9AB695'); g.addColorStop(1, '#75906F');
      ctx.beginPath(); ctx.ellipse(p[0], (p[1] + top[1]) / 2, 3.6 * k, (h * SHY * cam.zoom) * 0.55 + 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = g; ctx.fill();
      ctx.restore();
    }

    /* ── 경로선 — 건물 위에 얹어 항상 읽히게 ── */
    function route(t, active) {
      var pts = scene.route.map(function (p) { return [p[0], p[1], 0.5]; });
      ctx.save();
      ctx.shadowColor = 'rgba(44,91,76,.35)'; ctx.shadowBlur = 10;
      line(pts, 'rgba(255,255,255,.96)', 10);
      ctx.restore();
      line(pts, 'rgba(44,91,76,.92)', 6);
      line(pts, 'rgba(255,255,255,.95)', 2, [5, 10], -t * 0.05);
      chevrons(segOfStep(active));
    }

    function segOfStep(i) {
      var n = venue.steps.length, rn = scene.route.length - 1;
      if (rn <= 0) return [0, 0];
      var per = rn / n;
      var a = Math.min(rn - 1, Math.floor(i * per));
      var b = Math.min(rn, Math.ceil((i + 1) * per));
      return [a, Math.max(a + 1, b)];
    }

    function chevrons(seg) {
      var s = clamp(cam.zoom, 0.6, 2);
      for (var i = seg[0]; i < seg[1]; i++) {
        var p0 = scene.route[i], p1 = scene.route[i + 1];
        var dx = p1[0] - p0[0], dy = p1[1] - p0[1], len = Math.hypot(dx, dy);
        if (len < 2) continue;
        var count = Math.max(1, Math.floor(len / 40));
        for (var k = 0; k < count; k++) {
          var f = (k + 0.5) / count;
          var wx = p0[0] + dx * f, wy = p0[1] + dy * f;
          var p = sxy(wx, wy, 0.7), q = sxy(wx + dx / len * 8, wy + dy / len * 8, 0.7);
          var ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
          ctx.save();
          ctx.translate(p[0], p[1]); ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(5 * s * 0.9, 0); ctx.lineTo(-3 * s * 0.9, 3.2 * s * 0.9); ctx.lineTo(-3 * s * 0.9, -3.2 * s * 0.9);
          ctx.closePath(); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fill();
          ctx.restore();
        }
      }
    }

    /* ── 지하철 출구 ── */
    function station(st) {
      var x = st.x, y = st.y, w = 20, d = 10;
      quad(x, y - d / 2, x + w, y + d / 2, 0, 'rgba(96,98,90,.35)');
      for (var i = 0; i < 4; i++) {
        quad(x + 2 + i * 2.5, y - d / 2 + 1.5, x + 4.2 + i * 2.5, y + d / 2 - 1.5, 0.2, 'rgba(255,255,255,' + (0.75 - i * 0.12) + ')');
      }
      [[x + 1.5, y - d / 2], [x + w - 1.5, y - d / 2], [x + 1.5, y + d / 2], [x + w - 1.5, y + d / 2]].forEach(function (c) {
        line([[c[0], c[1], 0], [c[0], c[1], 6.4]], '#B6B1A2', clamp(cam.zoom * 1.5, 1, 2.6));
      });
      poly([[x, y - d / 2, 6.8], [x + w, y - d / 2, 6.8], [x + w, y + d / 2, 6.8], [x, y + d / 2, 6.8]],
        'rgba(232,228,216,.97)', 'rgba(186,181,166,.95)', 1);
      poly([[x + 1, y - d / 2, 6.9], [x + w - 1, y - d / 2, 6.9], [x + w - 1, y - d / 2 + 1.4, 6.9], [x + 1, y - d / 2 + 1.4, 6.9]], venue.lineColor);

      var p = sxy(x + w / 2, y, 7.2);
      if (!onScreen(p[0], p[1], 40)) return;
      var lx = clamp(p[0], 84, W - 84);
      pill(venue.station[getLang()], lx, p[1] - 20, { bg: 'rgba(23,24,26,.93)', color: '#fff', size: 10 });
      text(venue.line[getLang()], lx, p[1] - 5, { size: 8.8, color: '#5C6058', weight: 700, cull: false });
    }

    /* ── 지상 지형지물 ── */
    function leadLabel(str, ax, ay, o) {
      o = o || {};
      var dx = o.dx == null ? 26 : o.dx, dy = o.dy == null ? 0 : o.dy;
      var a = sxy(ax, ay, o.z == null ? 0.9 : o.z);
      var tx = a[0] + dx, ty = a[1] + dy;
      if (!onScreen(tx, ty, 30) && !onScreen(a[0], a[1], 10)) return;
      ctx.save();
      ctx.strokeStyle = 'rgba(150,145,130,.85)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(tx - 6, ty); ctx.stroke();
      ctx.beginPath(); ctx.arc(a[0], a[1], 2.2, 0, Math.PI * 2); ctx.fillStyle = '#8E8A7C'; ctx.fill();
      ctx.restore();
      text(str, tx, ty, { size: o.size || 9.2, color: o.color || '#3E423C', weight: 750, align: 'left', halo: 'rgba(252,250,244,.95)', haloW: 3.2 });
    }

    function L(v) {
      if (!v) return '';
      if (typeof v === 'string') return v;
      return v[getLang()] || v.en || '';
    }

    function propP(p, a) {
      if (a <= 0.01) return;
      var s = clamp(cam.zoom, 0.6, 2.6);
      ctx.save(); ctx.globalAlpha = a;
      if (p.kind === 'shopfront') {
        line([[p.x, p.y, 0.5], [p.x, p.y + p.len, 0.5]], '#DCC3AC', 3.4 * s);
        leadLabel(L(p.label), p.x, p.y + p.len / 2, { dx: p.sx == null ? 26 : p.sx, dy: p.dy || 0 });
      } else if (p.kind === 'stairs') {
        for (var i = 0; i < 4; i++) {
          line([[p.x, p.y + i * 2.2, -i * 0.45], [p.x + 11, p.y + i * 2.2, -i * 0.45]], 'rgba(112,108,96,.95)', 2 * clamp(s, .8, 1.5));
        }
        var b0 = sxy(p.x + 6, p.y + 2, 0.6);
        ctx.beginPath(); ctx.arc(b0[0], b0[1], 3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(44,91,76,.95)'; ctx.fill();
      } else if (p.kind === 'booth') {
        var q0 = sxy(p.x, p.y, 0), q1 = sxy(p.x + 8, p.y, 3.4);
        ctx.beginPath(); ctx.rect(q0[0] - 8, q1[1], 16, q0[1] - q1[1]);
        ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fill();
        ctx.strokeStyle = 'rgba(170,165,150,.9)'; ctx.lineWidth = 1; ctx.stroke();
        leadLabel(L(p.label) || 'Valet', p.x + 4, p.y, { dx: 22, dy: p.dy || -6 });
      } else if (p.kind === 'door') {
        /* 출입구 어닝 — 벽에서 도로 쪽으로 내민 천막 + 문 점 */
        poly([[p.x - 8, p.y, 3.2], [p.x + 8, p.y, 3.2], [p.x + 8, p.y + 4, 3.0], [p.x - 8, p.y + 4, 3.0]], 'rgba(44,91,76,.85)');
        poly([[p.x - 8, p.y, 3.2], [p.x + 8, p.y, 3.2], [p.x + 8, p.y, 2.2], [p.x - 8, p.y, 2.2]], 'rgba(44,91,76,.55)');
        var dp = sxy(p.x, p.y + 1, 1.1);
        ctx.beginPath(); ctx.arc(dp[0], dp[1], 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = '#2C5B4C'; ctx.stroke();
      } else if (p.kind === 'lift') {
        var lp = sxy(p.x, p.y, 1.2);
        ctx.beginPath(); ctx.arc(lp[0], lp[1], 4.2, 0, Math.PI * 2); ctx.fillStyle = 'rgba(44,91,76,.95)'; ctx.fill();
        leadLabel(L(p.label) || 'LIFT', p.x, p.y, { dx: p.dx || 22, dy: p.dy || 12 });
      }
      ctx.restore();
    }

    /* ── 지하 출입구 단면도(마지막 단계) ──
       매장이 네이버 플레이스에 직접 적어 둔 안내를 그대로 그린 도해:
       계단으로 내려가 → 문(간판 'GOLF STUDIO')을 열고 → 오른쪽 → 102호.
       실제 도면이 아니라 설명을 옮긴 그림이다. */
    function section(a) {
      if (a <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = a;

      ctx.fillStyle = 'rgba(250,249,245,.97)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#F8F6EF';
      ctx.fillRect(0, 0, W, Math.round(H * 0.33));

      var gy = Math.round(H * 0.30);            /* 지상(보도) 높이 */
      var floorY = Math.round(H * 0.84);         /* B1 바닥 */
      var L = Math.round(W * 0.09), R = Math.round(W * 0.94);

      /* 지상 — 과일가게 어닝(4단계 지도와 이어지는 지점) */
      ctx.fillStyle = '#F1EEE3'; ctx.fillRect(0, gy - Math.round(H * 0.10), W, Math.round(H * 0.10));
      ctx.fillStyle = 'rgba(44,91,76,.14)';
      ctx.fillRect(Math.round(W * 0.03), gy - Math.round(H * 0.075), Math.round(W * 0.30), Math.round(H * 0.045));
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      for (var aw = 0; aw < 6; aw++) {
        ctx.fillRect(Math.round(W * 0.03) + aw * Math.round(W * 0.05), gy - Math.round(H * 0.075), 2, Math.round(H * 0.045));
      }

      /* 지하 단면 */
      ctx.fillStyle = '#E7E3D6'; ctx.fillRect(0, gy, W, floorY - gy);
      /* 보도 */
      ctx.fillStyle = '#EFECE1'; ctx.fillRect(0, gy - 10, W, 10);
      ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.fillRect(0, gy - 1, W, 2);
      /* B1 바닥 */
      ctx.fillStyle = '#DCD8CA'; ctx.fillRect(0, floorY, W, H - floorY);
      ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fillRect(0, floorY, W, 2);

      /* 계단 — 지상에서 오른쪽 아래로 */
      var stepN = 9, stairTopX = Math.round(W * 0.14), stairBotX = Math.round(W * 0.52);
      var stepW = (stairBotX - stairTopX) / stepN;
      var stepH = (floorY - (gy + 4)) / stepN;
      for (var i = 0; i < stepN; i++) {
        var sx0 = stairTopX + i * stepW, sy0 = gy + 4 + i * stepH;
        ctx.fillStyle = i % 2 ? '#D2CDBD' : '#DBD6C6';
        ctx.fillRect(sx0, sy0, stepW + 1, stepH * 2.1);
        ctx.fillStyle = 'rgba(255,255,255,.66)';
        ctx.fillRect(sx0, sy0, stepW + 1, 2);
      }
      /* 난간 */
      ctx.strokeStyle = 'rgba(130,126,112,.8)'; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(stairTopX + 2, gy - 16); ctx.lineTo(stairBotX, floorY - 18);
      ctx.stroke();
      for (var q = 1; q <= 4; q++) {
        var fr = q / 5;
        var lx = stairTopX + 2 + (stairBotX - stairTopX - 2) * fr;
        var ly = gy - 16 + (floorY - 18 - (gy - 16)) * fr;
        ctx.strokeStyle = 'rgba(130,126,112,.55)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 13); ctx.stroke();
      }

      /* 문 — 계단을 다 내려서 마주 보는 벽 */
      var wallX = stairBotX, wallTop = floorY - Math.round((floorY - gy) * 0.62);
      ctx.fillStyle = '#CFC9B8'; ctx.fillRect(wallX, wallTop, 14, floorY - wallTop);
      var doorW = Math.round(W * 0.13), doorH = Math.round((floorY - gy) * 0.44);
      var dx = wallX + 14, dy = floorY - doorH;
      ctx.fillStyle = '#FBF4DE'; ctx.strokeStyle = 'rgba(186,176,146,.95)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(dx, dy, doorW, doorH); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(60,62,56,.10)'; ctx.fillRect(dx + 5, dy + 5, doorW - 10, doorH - 10);
      pill('GOLF STUDIO', dx + doorW / 2, dy - 13, { bg: 'rgba(23,24,26,.93)', color: '#fff', size: 8.4, h: 16, padX: 8 });

      /* 문 안쪽 — 오른쪽으로 꺾어 102호 */
      var rx = Math.round(W * 0.80), rw = Math.round(W * 0.13);
      ctx.fillStyle = '#F5F3E9'; ctx.strokeStyle = 'rgba(150,145,130,.9)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.rect(rx, floorY - doorH, rw, doorH); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(60,62,56,.07)'; ctx.fillRect(rx + 5, floorY - doorH + 5, rw - 10, doorH - 10);
      pill('102 · SPA HEUM', rx + rw / 2, floorY - doorH - 13, { bg: 'rgba(44,91,76,.96)', color: '#fff', size: 8.4, h: 16, padX: 8 });

      /* 문 → 오른쪽 화살표 */
      var ay = floorY - Math.round((floorY - gy) * 0.20);
      ctx.strokeStyle = 'rgba(44,91,76,.95)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(dx + doorW + 6, ay); ctx.lineTo(rx - 8, ay);
      ctx.moveTo(rx - 8, ay); ctx.lineTo(rx - 18, ay - 5.5);
      ctx.moveTo(rx - 8, ay); ctx.lineTo(rx - 18, ay + 5.5);
      ctx.stroke();

      /* 사람 — 계단 위 */
      var px = stairTopX + 8, py = gy - 16;
      ctx.beginPath(); ctx.arc(px, py, 4.6, 0, Math.PI * 2); ctx.fillStyle = '#2C5B4C'; ctx.fill();
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(44,91,76,.5)'; ctx.lineWidth = 2; ctx.stroke();

      /* 층 라벨 */
      pill('1F', L, gy - 18, { bg: 'rgba(255,255,255,.95)', color: '#4A4E46', size: 9, h: 16, padX: 8, line: 'rgba(226,222,210,.95)' });
      pill('B1', L, floorY + 16, { bg: 'rgba(255,255,255,.95)', color: '#4A4E46', size: 9, h: 16, padX: 8, line: 'rgba(226,222,210,.95)' });

      ctx.restore();
    }

    /* ── 단계 마커 ── */
    function markers(t, active) {
      scene.nodes.forEach(function (nd, i) {
        var p = sxy(nd.at[0], nd.at[1], 1);
        var on = i === active, done = i < active, r = on ? 10 : 7;
        if (on) {
          var pulse = (t % 1800) / 1800;
          ctx.beginPath(); ctx.arc(p[0], p[1], r + pulse * 15, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(44,91,76,' + (0.22 * (1 - pulse)) + ')'; ctx.fill();
        }
        ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
        ctx.fillStyle = on ? '#2C5B4C' : '#fff'; ctx.fill();
        ctx.lineWidth = on ? 2.4 : 2;
        ctx.strokeStyle = on ? '#fff' : 'rgba(44,91,76,' + (done ? 1 : 0.65) + ')';
        ctx.stroke();
        if (nd.kind === 'station') {
          ctx.beginPath(); ctx.arc(p[0], p[1], r * 0.36, 0, Math.PI * 2);
          ctx.fillStyle = on ? '#fff' : '#2C5B4C'; ctx.fill();
        } else if (nd.kind === 'dest') {
          ctx.beginPath();
          ctx.moveTo(p[0], p[1] - 2); ctx.lineTo(p[0] + 3.4, p[1] + 2.8); ctx.lineTo(p[0] - 3.4, p[1] + 2.8);
          ctx.closePath(); ctx.fillStyle = on ? '#fff' : '#2C5B4C'; ctx.fill();
        } else {
          text(String(i + 1), p[0], p[1] + 0.5, { size: on ? 10 : 8.5, color: on ? '#fff' : '#2C5B4C', weight: 800, halo: false });
        }
      });
    }

    function draw(dt) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      sky();
      ground();
      roads();

      var objs = [];
      scene.buildings.forEach(function (b) { objs.push({ k: b.y + b.d, f: function () { building(b); } }); });
      scene.trees.forEach(function (tr) { objs.push({ k: tr[1], f: function () { tree(tr[0], tr[1]); } }); });
      objs.sort(function (a, b) { return b.k - a.k; });   /* 먼 북쪽부터 */
      objs.forEach(function (o) { o.f(); });

      route(state.t, state.step);

      (scene.props || []).forEach(function (p) {
        p._a = p._a == null ? 0 : p._a;
        var want = state.step >= (p.from || 0) ? 1 : 0;
        p._a += (want - p._a) * (state.reduced ? 1 : Math.min(1, dt / 220));
        propP(p, p._a);
      });

      station(scene.station);

      markers(state.t, state.step);

      if (state.step === 0) {
        var you = sxy(scene.station.x + 10, scene.station.y + 4, 0.6);
        pill(T('you'), you[0] + 22, you[1] + 26, { bg: 'rgba(44,91,76,.96)', color: '#fff', size: 9.5, h: 18, padX: 10 });
      }

      if (scene.section) {
        var sec = scene.section;
        sec._a = sec._a == null ? 0 : sec._a;
        var wantS = state.step >= venue.steps.length - 1 ? 1 : 0;
        sec._a += (wantS - sec._a) * (state.reduced ? 1 : Math.min(1, dt / 240));
        if (sec._a > 0.01) section(sec._a);
      }
    }

    function focus(i, instant) {
      var c = venue.steps[i].cam;
      cam.tx = c.x; cam.ty = c.y; cam.tz = c.z || 0; cam.tzoom = c.zoom;
      if (instant) { cam.fx = cam.tx; cam.fy = cam.ty; cam.fz = cam.tz; cam.zoom = cam.tzoom; }
    }

    function tick(ts) {
      var dt = last ? Math.min(48, ts - last) : 16;
      last = ts; state.t = ts;
      var k = state.reduced ? 1 : 1 - Math.exp(-dt / 300);
      cam.fx += (cam.tx - cam.fx) * k;
      cam.fy += (cam.ty - cam.fy) * k;
      cam.fz += (cam.tz - cam.fz) * k;
      cam.zoom += (cam.tzoom - cam.zoom) * k;
      draw(dt);
      raf = global.requestAnimationFrame(tick);
    }

    return {
      resize: resize,
      start: function () { if (!raf) raf = global.requestAnimationFrame(tick); },
      stop: function () { if (raf) { global.cancelAnimationFrame(raf); raf = null; } },
      focus: focus,
      setStep: function (i) { state.step = i; focus(i); },
      setReduced: function (v) { state.reduced = v; },
      overview: function () { cam.tzoom = 0.44; cam.tx = 300; cam.ty = 40; cam.zoom = 0.4; }
    };
  }

  /* ══════════════════════════════════════════════════════════════════════
     5. 마운트
     ══════════════════════════════════════════════════════════════════════ */
  function mount(host, opts) {
    opts = opts || {};
    var shopKey = VENUE[opts.shop] ? opts.shop : 'heum';
    var lang = LANGS.indexOf(opts.lang) >= 0 ? opts.lang : 'en';
    /* /book 모달에 인라인으로 마운트될 때는 부모 문서의 lang 을 건드리지 않는다. */
    var standalone = opts.standalone !== false;
    var venue = VENUE[shopKey];
    var scene = SCENE[shopKey];
    var step = clamp(parseInt(opts.step, 10) || 0, 0, venue.steps.length - 1);

    var root = document.createElement('div');
    root.className = 'kpd';
    root.innerHTML =
      '<div class="kpd-tabs" hidden>' +
      '  <button type="button" class="kpd-tab" data-shop="heum"></button>' +
      '  <button type="button" class="kpd-tab" data-shop="mybom"></button>' +
      '</div>' +
      '<div class="kpd-stage">' +
      '  <canvas class="kpd-canvas" role="img" aria-label="" tabindex="0"></canvas>' +
      '  <div class="kpd-top">' +
      '    <span class="kpd-badge"><i></i><span class="kpd-badge-t"></span></span>' +
      '    <div class="kpd-langs" role="group" aria-label="Language"></div>' +
      '  </div>' +
      '  <p class="kpd-hint"></p>' +
      '</div>' +
      '<div class="kpd-card">' +
      '  <div class="kpd-dots" role="tablist"></div>' +
      '  <p class="kpd-kicker"></p>' +
      '  <h3 class="kpd-title" aria-live="polite"></h3>' +
      '  <p class="kpd-body"></p>' +
      '  <div class="kpd-row">' +
      '    <button type="button" class="kpd-btn kpd-prev"></button>' +
      '    <button type="button" class="kpd-btn kpd-next"></button>' +
      '  </div>' +
      '  <div class="kpd-maps">' +
      '    <a class="kpd-map kpd-google" target="_blank" rel="noopener"></a>' +
      '    <a class="kpd-map kpd-naver" target="_blank" rel="noopener"></a>' +
      '  </div>' +
      '  <p class="kpd-src"></p>' +
      '</div>';
    host.appendChild(root);

    var $ = function (s) { return root.querySelector(s); };
    var canvas = $('.kpd-canvas'), dots = $('.kpd-dots'), kicker = $('.kpd-kicker');
    var titleEl = $('.kpd-title'), bodyEl = $('.kpd-body');
    var prevBtn = $('.kpd-prev'), nextBtn = $('.kpd-next');
    var gLink = $('.kpd-google'), nLink = $('.kpd-naver');
    var srcEl = $('.kpd-src'), badgeT = $('.kpd-badge-t'), hint = $('.kpd-hint');
    var langsBox = $('.kpd-langs'), tabs = $('.kpd-tabs');

    /* /book 상세 모달의 iframe 안에서 쓰일 때 부모와 대화한다(2026-12-14).
       · height — 카드 문구 길이가 언어마다 달라 iframe 높이를 부모가 맞춘다.
       · step — 부모가 GA4(directions_step)로 어느 단계까지 봤는지 셀 수 있게 알린다.
       · lang — 부모가 화면 언어를 바꾸면 iframe 을 다시 읽지 않고 그 자리에서 전환한다. */
    var embedded = !!(global.parent && global.parent !== global);
    function postToParent(type, data) {
      if (!embedded) return;
      var msg = { source: 'kpass-directions', type: type };
      if (data) for (var k in data) {
        if (Object.prototype.hasOwnProperty.call(data, k)) msg[k] = data[k];
      }
      try { global.parent.postMessage(msg, '*'); } catch (e) {}
    }
    function onParentMsg(e) {
      var d = e && e.data;
      if (!d || d.source !== 'kpass-parent') return;
      if (d.type === 'lang' && LANGS.indexOf(d.lang) >= 0 && d.lang !== lang) {
        lang = d.lang;
        document.documentElement.setAttribute('lang', lang);
        renderLang();
      }
    }
    if (embedded) global.addEventListener('message', onParentMsg);

    var reduced = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var R = Renderer(canvas, venue, scene, function () { return lang; });
    R.setReduced(reduced);

    function T(key) { var u = UI[lang] || UI.en; return u[key] || UI.en[key] || key; }
    function tf(key, vars) {
      var s = T(key);
      Object.keys(vars).forEach(function (k) { s = s.replace('{' + k + '}', vars[k]); });
      return s;
    }
    function mapsUrls() {
      return {
        g: 'https://www.google.com/maps/dir/?api=1&travelmode=walking' +
          '&origin=' + venue.exitGeo[0] + ',' + venue.exitGeo[1] +
          '&destination=' + venue.geo[0] + ',' + venue.geo[1] +
          '&destination_place_id=' + venue.placeId,
        n: venue.naver
      };
    }

    function renderStep() {
      var st = venue.steps[state.step], n = venue.steps.length;
      kicker.textContent = tf('step', { n: state.step + 1, m: n }) + ' · ' + venue.total[lang];
      titleEl.textContent = st.t[lang];
      bodyEl.innerHTML = st.b[lang];
      prevBtn.disabled = state.step === 0;
      var isLast = state.step === n - 1;
      nextBtn.textContent = isLast ? T('finish') : T('next');
      nextBtn.classList.toggle('kpd-go', isLast);
      Array.prototype.forEach.call(dots.children, function (d, i) {
        d.classList.toggle('on', i === state.step);
        d.classList.toggle('done', i < state.step);
        d.setAttribute('aria-selected', i === state.step ? 'true' : 'false');
        d.setAttribute('aria-label', (i + 1) + '. ' + venue.steps[i].t[lang]);
      });
      var u = mapsUrls();
      gLink.href = u.g; nLink.href = u.n;
      gLink.setAttribute('aria-label', T('maps_google') + ' — ' + venue.name[lang]);
      nLink.setAttribute('aria-label', T('maps_naver') + ' — ' + venue.name[lang]);
      srcEl.innerHTML = '<b>' + T('keys') + '</b> ' + venue.src[lang];
      if (hint && state.step > 0) hint.style.opacity = '0';
      canvas.setAttribute('aria-label', st.t[lang] + ' — ' + st.b[lang].replace(/<[^>]+>/g, ''));
      postToParent('step', { step: state.step + 1, total: n, shop: shopKey, lang: lang });
      /* 인라인 마운트용 콜백 — 단계가 실제로 바뀐 때만 알린다(언어 전환은 제외). */
      if (typeof opts.onStep === 'function' && lastSent !== state.step) {
        lastSent = state.step;
        try { opts.onStep({ step: state.step + 1, total: n, shop: shopKey, lang: lang }); } catch (e) {}
      }
    }

    function renderLang() {
      Array.prototype.forEach.call(langsBox.children, function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-lang') === lang ? 'true' : 'false');
      });
      gLink.innerHTML = iconPin() + '<span>' + T('maps_google') + '</span>';
      nLink.innerHTML = iconPin() + '<span>' + T('maps_naver') + '</span>';
      hint.textContent = T('swipe');
      badgeT.textContent = venue.badge[lang];
      prevBtn.textContent = T('back');
      renderStep();
    }

    var state = { step: step };
    var lastSent = -1;

    function go(i) {
      var next = clamp(i, 0, venue.steps.length - 1);
      if (next === state.step) return;
      state.step = next;
      R.setStep(next);
      renderStep();
    }

    LANGS.forEach(function (L) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('data-lang', L);
      b.textContent = L === 'en' ? 'EN' : L === 'ja' ? '日本語' : L === 'zh-Hant' ? '繁體' : '简体';
      b.addEventListener('click', function () {
        lang = L;
        if (standalone) document.documentElement.setAttribute('lang', L);
        renderLang();
      });
      langsBox.appendChild(b);
    });

    venue.steps.forEach(function (s, i) {
      var d = document.createElement('button');
      d.type = 'button'; d.className = 'kpd-dot'; d.setAttribute('role', 'tab');
      d.addEventListener('click', function () { go(i); });
      dots.appendChild(d);
    });

    prevBtn.addEventListener('click', function () { go(state.step - 1); });
    nextBtn.addEventListener('click', function () {
      if (state.step === venue.steps.length - 1) global.open(mapsUrls().g, '_blank', 'noopener');
      else go(state.step + 1);
    });

    var px = null, py = null;
    canvas.addEventListener('pointerdown', function (e) { px = e.clientX; py = e.clientY; });
    canvas.addEventListener('pointerup', function (e) {
      if (px == null) return;
      var dx = e.clientX - px, dy = e.clientY - py;
      if (Math.abs(dx) > 34 && Math.abs(dx) > Math.abs(dy) * 1.4) go(state.step + (dx < 0 ? 1 : -1));
      px = null;
    });
    canvas.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { go(state.step + 1); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { go(state.step - 1); e.preventDefault(); }
    });

    if (opts.tabs) {
      tabs.hidden = false;
      Array.prototype.forEach.call(tabs.querySelectorAll('.kpd-tab'), function (b) {
        var k = b.getAttribute('data-shop');
        b.textContent = VENUE[k].name.en + ' · ' + VENUE[k].kr;
        b.setAttribute('aria-pressed', k === shopKey ? 'true' : 'false');
        b.addEventListener('click', function () {
          if (k === shopKey) return;
          var url = new URL(global.location.href);
          url.searchParams.set('shop', k);
          url.searchParams.set('lang', lang);
          url.searchParams.delete('step');
          global.location.href = url.toString();
        });
      });
    }

    R.resize();
    renderLang();
    R.overview();
    R.setStep(state.step);
    R.start();
    if (reduced) R.focus(state.step, true);
    else global.setTimeout(function () { R.focus(state.step); }, 80);

    var ro = null;
    if (global.ResizeObserver) {
      ro = new global.ResizeObserver(function () { R.resize(); });
      ro.observe(canvas);
    } else {
      global.addEventListener('resize', function () { R.resize(); });
    }
    /* 부모(모달)가 iframe 높이를 맞출 수 있게 컴포넌트 높이를 보낸다. */
    var hro = null;
    function postHeight() {
      postToParent('height', { height: Math.ceil(root.getBoundingClientRect().height) });
    }
    if (embedded && global.ResizeObserver) {
      hro = new global.ResizeObserver(postHeight);
      hro.observe(root);
    }
    postHeight();

    root.addEventListener('pointerdown', function () { hint.style.opacity = '0'; }, { once: true });
    global.setTimeout(function () { hint.style.opacity = '0'; }, 5200);

    return {
      el: root, go: go,
      setLang: function (L) { if (LANGS.indexOf(L) < 0) return; lang = L; renderLang(); },
      destroy: function () {
        R.stop(); if (ro) ro.disconnect(); if (hro) hro.disconnect();
        if (embedded) global.removeEventListener('message', onParentMsg);
        root.remove();
      }
    };
  }

  function iconPin() {
    return '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 18s6-5.1 6-9.4A6 6 0 0 0 4 8.6C4 12.9 10 18 10 18Z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="10" cy="8.4" r="2.1" stroke="currentColor" stroke-width="1.6"/></svg>';
  }

  global.KPassDirections = {
    version: '0.9.2-preview',
    mount: mount,
    data: VENUE,
    scene: SCENE,
    langs: LANGS
  };
})(window);
