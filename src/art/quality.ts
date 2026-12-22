export const choices={
  auto:['自动','根据实际帧率调整分辨率和反射频率。'],
  low:['流畅','降低阴影、反射和采样分辨率，保留天气与飞溅。'],
  high:['精细','更细的阴影和湿路倒影，适合日常竞速。'],
  ultra:['极致','最高采样率、局部反射、接触阴影和细节。耗电和显存占用更高。'],
} as const
export type Quality=keyof typeof choices
export const profiles=Object.keys(choices) as Quality[]
export const qualityMode=(key:string|null)=>profiles.find(q=>q===key)??'auto'
export const motionOptions=['关闭','自然','强烈'] as const
export const budgets={
  low:{scale:1,limit:1.2e6,shadow:768,reflection:384,cube:64,detail:0},
  high:{scale:1.38,limit:3.55e6,shadow:1792,reflection:736,cube:128,detail:1},
  ultra:{scale:1.84,limit:7.2e6,shadow:3072,reflection:1200,cube:256,detail:2},
}
