// Zafiro · red neuronal. La capa de fibras se dibuja solo al cambiar el tamaño.
(() => {
  const canvas = document.getElementById('neuronas')
  const ctx = canvas?.getContext('2d')
  if (!ctx) return
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const small = matchMedia('(max-width: 850px)')
  const layer = document.createElement('canvas')
  const ink = layer.getContext('2d')
  const tau = Math.PI * 2
  const pulses = []
  const sparks = []
  const outline = 'M60 274 C24 241 39 176 76 151 Q81 116 116 107 Q135 74 179 77 C197 51 225 55 245 56 C272 32 310 38 330 48 C380 36 417 57 428 75 Q476 74 492 119 Q532 137 536 172 Q575 209 553 246 Q554 295 507 315 C474 320 453 301 435 319 C398 341 359 317 328 342 C285 351 272 326 261 300 C238 301 218 336 185 329 C149 350 107 334 97 302 Q70 301 60 274Z'
  const rear = 'M355 341 C389 327 420 351 456 323 C480 306 532 326 514 354 Q497 400 441 396 C391 391 387 353 355 355 Z'
  const stem = 'M296 337 Q343 363 368 340 C373 373 399 398 397 432 L369 441 Q351 390 308 369Z'
  const folds = [
    'M77 192 Q90 153 130 149 C176 151 177 100 223 108 S238 74 278 76',
    'M46 222 C70 259 104 186 152 207 S197 147 246 145 Q278 146 282 113',
    'M82 276 C139 278 106 237 163 242 S249 232 271 191 Q293 162 319 174',
    'M137 135 Q118 105 164 93 M208 197 C239 184 218 214 260 225',
    'M155 327 C146 282 173 262 212 277 Q259 296 287 252',
    'M300 58 Q327 80 310 118 C300 144 375 181 313 238',
    'M344 71 C351 111 387 91 376 147 S392 190 374 245',
    'M403 61 C382 107 457 109 432 149 S473 224 407 218',
    'M450 95 Q468 132 496 135 M499 158 C460 194 517 210 492 237 Q463 265 502 284',
    'M529 190 Q553 233 514 258 M351 298 C378 300 389 256 411 253 S424 288 462 286',
    'M248 292 C298 300 289 227 354 249 S412 211 431 203',
    'M286 328 Q296 284 350 277 M391 337 Q435 381 495 336 M398 365 Q447 411 504 353'
  ]
  let seed, scale, x0, y0, raf = 0, last = 0, elapsed = 0
  let pointer = null
  const rand = () => (seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296
  const jitter = () => rand() + rand() + rand() - 1.5
  function dot(c,x,y,r,color) {
    c.beginPath()
    c.fillStyle = color
    c.arc(x,y,r,0,tau)
    c.fill()
  }
  function glow(c,x,y,r,red,opacity) {
    const g = c.createRadialGradient(x,y,0,x,y,r)
    const rgb = red ? '255,45,60' : '209,222,255'
    g.addColorStop(0,'rgba('+rgb+','+opacity+')')
    g.addColorStop(.23,'rgba('+rgb+','+opacity*.28+')')
    g.addColorStop(1,'rgba('+rgb+',0)')
    dot(c,x,y,r,g)
  }
  function trace(d,edge) {
    const path = document.createElementNS('http://www.w3.org/2000/svg','path')
    path.setAttribute('d',d)
    const size = path.getTotalLength()
    const pts = []
    for (let i=0;i<size;i+=2) pts.push(path.getPointAtLength(i))
    const red = !edge && rand()<.28
    for(let k=0;k<(edge?17:11);k++){
      const offset = jitter()*(edge?6:12)
      const phase = rand()*tau, freq=rand()*.03+.012
      ink.beginPath()
      for(let j=0;j<pts.length;j++){
        const p=pts[j]
        const w=Math.sin(j*freq+phase)
        const x=p.x+offset*w+jitter()*.5, y=p.y+offset*Math.cos(j*freq*1.5+phase)+jitter()*.4
        if(j===0 || Math.hypot(p.x-pts[j-1].x,p.y-pts[j-1].y)>7)ink.moveTo(x,y)
        else ink.lineTo(x,y)
        if(rand()<.21){
          ink.fillStyle='rgba(240,244,255,'+(.12+rand()*.66)+')'
          ink.fillRect(x+jitter()*6,y+jitter()*6,rand()*1.5+.35,1.15)
        }
      }
      ink.lineWidth=.48+rand()*.42
      ink.strokeStyle=red?'rgba(255,74,83,.11)':'rgba(209,217,232,'+(edge ? .12 : .07)+')'
      ink.stroke()
    }
    if(size>65)pulses.push({pts,phase:rand(),speed:.012+rand()*.045,hot:rand()>.38})
  }
  function build() {
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w || !h)return
    const ratio=Math.min(devicePixelRatio || 1,2)
    canvas.width=layer.width=Math.round(w*ratio)
    canvas.height=layer.height=Math.round(h*ratio)
    seed=3867
    pulses.length=sparks.length=0
    scale=ratio*Math.min(w/(small.matches ? 1060 : 690),h/(small.matches ? 440 : 675))
    x0=canvas.width*(small.matches ? .714 : .5)-300*scale
    y0=canvas.height*.50-234*scale
    ink.setTransform(scale,0,0,scale,x0,y0)
    glow(ink,300,230,320,false,.075)
    glow(ink,456,204,247,true,.08)
    const mask = new Path2D(outline+' '+rear+' '+stem)
    const points=[]
    for(let i=0;i<4000;i++){
      const x=rand()*940-166,y=rand()*720-127
      const inside=ink.isPointInPath(mask,x0+x*scale,y0+y*scale)
      if(!inside){
        dot(ink,x,y,rand()*.83+.12,'rgba(208,213,226,'+rand()*.21+')')
        continue
      }
      points.push({x,y,energy:rand(),red:rand()<.069})
    }
    ink.lineWidth=.52
    for(let i=0;i<points.length;i++){
      const a=points[i]
      const max=33+rand()*25
      for(let j=0;j<i;j++){
        const b=points[j], dx=a.x-b.x,dy=a.y-b.y
        if(Math.abs(dx)>max||Math.abs(dy)>max) continue
        const d=Math.hypot(dx,dy)
        if(d>max)continue
        ink.beginPath()
        ink.moveTo(a.x,a.y)
        ink.lineTo(b.x,b.y)
        ink.strokeStyle=(a.red||b.red?'rgba(255,83,90,':'rgba(202,213,234,')+(1-d/max)*.45+')'
        ink.stroke()
      }
    }
    for(const path of [outline,stem,rear])trace(path,true)
    for(const path of folds)trace(path,false)
    for (const a of points) {
      if(a.red || a.energy>.96){
        glow(ink,a.x,a.y,a.red?27:14,a.red,a.red ? .78 : .45)
        sparks.push({...a,phase:rand()*tau})
      }
      dot(ink,a.x,a.y,.48+Math.pow(a.energy,4)*1.72,a.red?'#ff4b55':'rgba(235,241,255,'+(.35+a.energy*.61)+')')
    }
    frame()
  }
  function frame() {
    ctx.setTransform(1,0,0,1,0,0)
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(layer,0,0)
    ctx.setTransform(scale,0,0,scale,x0,y0)
    ctx.globalCompositeOperation='lighter'
    for(const s of sparks) {
      const k=Math.pow((1+Math.cos(s.phase+elapsed*1.9))/2,5)
      if(k>.18) glow(ctx,s.x,s.y,10+18*k,s.red,k*.7)
    }
    for(const path of pulses) {
      const {pts,phase,speed,hot}=path
      const t=(phase+elapsed*speed)%1
      const i=Math.floor(t*pts.length)
      const p=pts[i]
      const power=Math.min(1,t*10,(1-t)*10)
      for(let k=1;k<Math.min(i,22);k++) {
        const q=pts[i-k]
        dot(ctx,q.x,q.y,1.2-k*.04,(hot?'rgba(255,24,38,':'rgba(173,200,244,')+power*(1-k/22)+')')
      }
      glow(ctx,p.x,p.y,hot?36:20,hot,.88*power)
      dot(ctx,p.x,p.y,2.45*power,hot?'#ff7366':'#fff')
    }
    if(pointer)glow(ctx,pointer.x,pointer.y,95,true,.33)
    ctx.globalCompositeOperation='source-over'
  }
  function tick(now) {
    if(now-last>=1000/30){
      elapsed+=Math.min((now-last)/1000,.06)
      last=now
      frame()
    }
    raf=requestAnimationFrame(tick)
  }
  function refresh() {
    cancelAnimationFrame(raf)
    if(document.hidden||!document.body.classList.contains('private-lock'))return
    pointer=null
    build()
    if(!still.matches)raf=requestAnimationFrame(tick)
  }
  canvas.parentElement.addEventListener('pointermove',e=>{
    const rect=canvas.getBoundingClientRect()
    pointer={x:((e.clientX-rect.left)*canvas.width/rect.width-x0)/scale,y:((e.clientY-rect.top)*canvas.height/rect.height-y0)/scale}
  })
  canvas.parentElement.addEventListener('pointerleave',()=>{pointer=null})
  new ResizeObserver(refresh).observe(canvas)
  new MutationObserver(refresh).observe(document.body,{attributes:true,attributeFilter:['class']})
  document.addEventListener('visibilitychange',refresh)
  still.addEventListener('change',refresh)
})()
