import {court,initialPosition} from './physics.js'

// Four known points on the ground give a projective mapping (homography).
// The ball is on that plane ONLY at the bottom of the bounce. Never project
// the airborne ball directly onto the ground to get a distance.
const x=court.box,y=court.width/2
const corners=[[-x,-y],[x,-y],[x,y],[-x,y]]
function solve(m){
  for(let k=0;k<8;k++){
    let i=k
    for(let j=k+1;j<8;j++)if(Math.abs(m[j][k])>Math.abs(m[i][k]))i=j
    ;[m[i],m[k]]=[m[k],m[i]]
    const p=m[k][k]
    if(Math.abs(p)<1e-10)throw Error('Corners are too close to a straight line.')
    for(let j=k;j<9;j++)m[k][j]/=p
    for(let i=0;i<8;i++){
      if(i===k)continue
      const q=m[i][k]
      for(let j=k;j<9;j++)m[i][j]-=q*m[k][j]
    }
  }
  return m.map(r=>r[8])
}
export function calibrate(marks){
  if(marks.length!==4)throw Error('Mark all four service corners.')
  const [a,b,c,d]=marks
  if(b.x-a.x<.085||c.x-d.x<.085||c.y+d.y-b.y-a.y<.028)throw Error('Begin at the far left. Mark the two far corners first, then the near right and near left.')
  const m=[]
  for(let i=0;i<4;i++) {
    const {x:u,y:v}=marks[i],n=marks[(i+1)%4],after=marks[(i+2)%4]
    const cross=(n.x-u)*(after.y-v)-(n.y-v)*(after.x-u)
    if(!Number.isFinite(cross)||cross<.003)throw Error('Check the order and spacing. All four corners need to be visible.')
    const [s,t]=corners[i]
    m.push([u,v,1,0,0,0,-u*s,-v*s,s],[0,0,0,u,v,1,-u*t,-v*t,t])
  }
  const H=solve(m)
  return function(u,v,dir=1){
    const z=H[6]*u+H[7]*v+1
    if(Math.abs(z)<1e-7)return null
    return {bx:dir*(H[3]*u+H[4]*v+H[5])/z,by:dir*(H[0]*u+H[1]*v+H[2])/z}
  }
}
export function projectBounce(track,marks,side,origin){
  const pos=initialPosition()
  if(side===-1){pos.side=-1;pos.bx*=-1}
  if(!marks)return {p:pos,mode:'assumed'}
  if(origin){pos.lateral=origin.lateral;pos.forward=origin.forward}
  const convert=calibrate(marks)
  const {x,y}=track.bounce
  const foot=y+track.radius,dir=track.direction
  const p=convert(x,foot,dir)
  if(!p||!Number.isFinite(p.bx+p.by)||p.by<0||p.by>8.7||Math.abs(p.bx)>5.9)
    return {mode:'outside',p:pos}
  const check=convert(x,foot+.0025,dir)
  const sensitive=!check||Math.hypot(check.by-p.by,check.bx-p.bx)>.55
  // Withhold disputed calls when a small image shift crosses a line.
  const margin=pt=>Math.min(Math.abs(pt.bx),Math.abs(Math.abs(pt.bx)-court.width/2),Math.abs(pt.by-court.box),Math.abs(pt.by))
  const nearLine=margin(p)<.12||[[.0015,0],[-.0015,0],[0,.0015],[0,-.0015]].some(([dx,dy])=>{
    const q=convert(x+dx,foot+dy,dir)
    return !q||margin(p)<=Math.hypot(q.bx-p.bx,q.by-p.by)
  })
  return {p:{...pos,...p},mode:'mapped',sensitive,nearLine}
}
// The synthetic clip has a known court, as if the four corners were tapped.
// Its contact, path, bounce and times must all be obtained from the pixels.
export function sampleCorners(){
  return corners.map(([s,t])=>({x:(157+(s+court.half)*51-t*28)/1280,y:(445+t*9)/1280}))
}

