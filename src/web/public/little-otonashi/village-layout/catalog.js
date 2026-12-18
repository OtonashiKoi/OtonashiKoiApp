const village = {
  "groundY": 258,
  "townNpcs": {
    "shop": {
      "name": "商店接待員",
      "venue": "雜貨店",
      "street": "town",
      "door": 178,
      "floor": 258,
      "scale": 0.89,
      "npcX": 246,
      "sign": [
        0,
        51,
        85
      ]
    },
    "quest": {
      "name": "任務接待員",
      "venue": "冒險者公會",
      "street": "town",
      "door": 848,
      "floor": 258,
      "scale": 1.14,
      "npcX": 290,
      "sign": [
        0,
        62,
        99
      ]
    },
    "smith": {
      "name": "鐵匠",
      "venue": "鐵匠鋪",
      "street": "town",
      "door": 391,
      "floor": 258,
      "scale": 1.05,
      "npcX": 167,
      "sign": [
        -19,
        55,
        74
      ]
    },
    "appraise": {
      "name": "拍賣行鑑定師",
      "venue": "鑑定所",
      "street": "foundry",
      "door": 700,
      "floor": 181,
      "scale": 0.91,
      "npcX": 254,
      "sign": [
        0,
        50,
        76
      ]
    },
    "pets": {
      "name": "寵物照護員",
      "venue": "寵物照護所",
      "street": "garden",
      "door": 243,
      "floor": 258,
      "scale": 0.87,
      "npcX": 185,
      "sign": [
        0,
        45,
        86
      ]
    },
    "story": {
      "name": "艾妲",
      "venue": "圖書室",
      "street": "garden",
      "door": 800,
      "floor": 184,
      "scale": 1.02,
      "npcX": 302,
      "sign": [
        0,
        57,
        80
      ]
    },
    "alchemy": {
      "name": "煉金師",
      "venue": "鍊金工房",
      "street": "foundry",
      "door": 239,
      "floor": 258,
      "scale": 0.86,
      "npcX": 216,
      "sign": [
        0,
        45,
        80
      ]
    }
  },
  "regions": {
    "town": {
      "name": "新手村",
      "area": "新手村",
      "theme": "town",
      "cap": 0,
      "tone": 0,
      "district": true,
      "width": 1110,
      "ledges": [],
      "stairs": [],
      "gates": [
        [
          "caps",
          44
        ],
        [
          "foundry",
          532
        ],
        [
          "garden",
          972
        ],
        [
          "meadow1",
          1064
        ]
      ]
    },
    "foundry": {
      "name": "新手村・工坊街",
      "area": "新手村",
      "theme": "town",
      "district": true,
      "cap": 0,
      "tone": 0,
      "width": 1020,
      "ledges": [
        [
          572,
          181,
          244
        ]
      ],
      "stairs": [
        [
          426,
          572,
          258,
          181
        ],
        [
          816,
          952,
          181,
          258
        ]
      ],
      "gates": [
        [
          "town",
          50
        ],
        [
          "garden",
          990
        ]
      ]
    },
    "garden": {
      "name": "新手村・花園",
      "area": "新手村",
      "theme": "town",
      "district": true,
      "cap": 0,
      "tone": 0,
      "width": 1152,
      "ledges": [
        [
          684,
          184,
          223
        ]
      ],
      "stairs": [
        [
          534,
          684,
          258,
          184
        ],
        [
          907,
          1044,
          184,
          258
        ]
      ],
      "gates": [
        [
          "town",
          46
        ],
        [
          "foundry",
          1108
        ]
      ]
    }
  }
};
