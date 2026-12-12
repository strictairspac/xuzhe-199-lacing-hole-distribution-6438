import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  {
    "key": "width",
    "label": "外宽",
    "type": "number",
    "unit": "mm",
    "min": 15,
    "max": 250,
    "step": 0.1
  },
  {
    "key": "height",
    "label": "外高",
    "type": "number",
    "unit": "mm",
    "min": 15,
    "max": 250,
    "step": 0.1
  },
  {
    "key": "radius",
    "label": "外圆角半径",
    "type": "number",
    "unit": "mm",
    "min": 1,
    "max": 125,
    "step": 0.1
  }
]

export const seedRecords: Item[] = [
  {
    "id": "199-1",
    "name": "横式工作牌",
    "group": "大件",
    "note": "圆角较宽。",
    "values": {
      "width": 82,
      "height": 42,
      "radius": 16
    }
  },
  {
    "id": "199-2",
    "name": "竖式工作牌",
    "group": "大件",
    "note": "长边留白。",
    "values": {
      "width": 52,
      "height": 85,
      "radius": 17
    }
  },
  {
    "id": "199-3",
    "name": "短绳签",
    "group": "小件",
    "note": "靠近上缘穿绳。",
    "values": {
      "width": 41,
      "height": 29,
      "radius": 12
    }
  },
  {
    "id": "199-4",
    "name": "料架卡",
    "group": "小件",
    "note": "同宽短边。",
    "values": {
      "width": 49,
      "height": 29,
      "radius": 13
    }
  },
  {
    "id": "199-5",
    "name": "档袋签",
    "group": "中件",
    "note": "核对左下角。",
    "values": {
      "width": 62,
      "height": 41,
      "radius": 15
    }
  },
  {
    "id": "199-6",
    "name": "挂包签",
    "group": "中件",
    "note": "练习较长闭合边。",
    "values": {
      "width": 73,
      "height": 55,
      "radius": 18
    }
  }
]
