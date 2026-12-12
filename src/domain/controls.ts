import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {
    "key": "inset",
    "label": "孔中心距外缘",
    "type": "number",
    "unit": "mm",
    "min": 1,
    "max": 20,
    "step": 0.1
  },
  {
    "key": "pitch",
    "label": "目标针距",
    "type": "number",
    "unit": "mm",
    "min": 2,
    "max": 25,
    "step": 0.1
  },
  {
    "key": "tolerance",
    "label": "针距允许偏差",
    "type": "number",
    "unit": "mm",
    "min": 0.01,
    "max": 3,
    "step": 0.01
  },
  {
    "key": "corners",
    "label": "每角最少孔数",
    "type": "number",
    "unit": "孔",
    "min": 0,
    "max": 20,
    "step": 1
  }
]

export const scenarios: Scenario[] = [
  {
    "name": "常规细线",
    "description": "以 4.5 mm 定目标，角内至少两孔。",
    "values": {
      "inset": 3,
      "pitch": 4.5,
      "tolerance": 0.2,
      "corners": 2
    }
  },
  {
    "name": "粗线试排",
    "description": "增大针距，核对角内孔与闭合误差。",
    "values": {
      "inset": 4,
      "pitch": 11,
      "tolerance": 0.2,
      "corners": 2
    }
  },
  {
    "name": "边余试排",
    "description": "检查加大边距的圆角取孔。",
    "values": {
      "inset": 7,
      "pitch": 5,
      "tolerance": 0.3,
      "corners": 1
    }
  }
]
