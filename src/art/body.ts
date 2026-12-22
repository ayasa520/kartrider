import {Kit,clamp,mix,smooth,range,profile,lerp,type P,type Material} from './mesh'
import type {Finishes} from './finishes'

export const front=-1.31,rear=1.345
const axles=[front,rear],nose=-2.264,tail=2.19
const sides=[-1,1]

// Longitudinal stations in model metres — z, shoulder half-width, deck
// height, crown of each wing. The belt is cut out around both actual axles.
const wedge=profile([
  [nose,.897,.446,.515],[-2.16,.939,.489,.596],[-1.93,.982,.55,.738],
  [-1.65,.99,.61,.804],[front,.991,.651,.831],[-.92,.968,.704,.804],
  [-.5,.928,.739,.776],[-.17,.91,.752,.766],[.44,.95,.761,.796],
  [.88,1.002,.757,.84],[rear,1.042,.756,.874],[1.8,1.025,.768,.854],[tail,.97,.81,.81],
])
const spider=profile([
  [nose,.845,.49,.546],[-2.17,.911,.543,.625],[-1.9,.96,.587,.739],
  [-1.64,.981,.632,.809],[front,.988,.669,.842],[-.94,.967,.706,.809],
  [-.48,.919,.755,.743],[-.02,.91,.751,.724],[.49,.934,.745,.751],
  [.92,1.009,.741,.835],[rear,1.045,.748,.884],[1.81,1.004,.749,.833],[tail,.938,.79,.783],
])
export class Coachwork {
  private readonly surface:ReturnType<typeof profile>
  readonly kit=new Kit()
  readonly aft:number
  constructor(readonly m:Finishes,readonly gt:boolean){
    this.surface=gt?spider:wedge
    this.aft=gt?.7:.6
    this.shell()
    this.cabin()
    this.doors()
    this.nose()
    this.stern()
  }
  width(z:number){return this.surface(z,1)}
  // Left and right scallops in the bonnet, haunches and curved outer return.
  top(t:number,z:number,lift=0):P{
    const u=Math.abs(t), w=this.width(z)
    const crown=this.surface(z,2),peak=this.surface(z,3)
    const fade=smooth((-z-.71)/.4)+smooth((z-.72)/.5)
    const rise=this.gt?smooth((u-.23)/.64):smooth((u-.503)/.365)
    const ridge=this.gt?0:Math.max(0,1-Math.abs(u-.55)/.13)*.024*fade
    const gather=this.gt?u**7:clamp((u-.855)/.145)**2.38
    const y=mix(crown,peak,rise)-.018*u*u-ridge-.07*gather
    return [w*t,y+lift,this.zAt(z,u)]
  }
  private zAt(z:number,u:number){
    return z+Math.abs(u)**(this.gt?2:2.5)*(.192*smooth((-z-1.83)/.434)-.102*smooth((z-1.78)/.41))
  }
  private arch(z:number){
    const d=Math.min(Math.abs(z-front),Math.abs(z-rear))
    return d>.394?.143:.354+Math.sqrt(Math.max(0,.394**2-d*d))
  }
  edge(z:number,y:number){
    const high=this.top(1,z)[1], t=clamp((high-y)/(high-.143))
    const door=smooth((z+.94)/.29)*(1-smooth((z-.71)/.28))
    const waist=this.gt?.055*Math.sin(Math.PI*t):.037*smooth((t-.07)/.6)
    const taper=.06*smooth((Math.abs(z)-1.68)/.6)*smooth((t-.47)/.52)
    return this.width(z)-door*waist+.022*Math.sin(t*Math.PI)-.022*t-taper
      +.009*door*Math.sin(t*Math.PI*2)
  }
  side(s:number,z:number,y:number,off=0):P{
    return [s*(this.edge(z,y)+off),y,this.zAt(z,1)]
  }
  private shell(){
    const k=this.kit,m=this.m
    const stations=new Set(Array.from({length:105},(_,i)=>mix(nose,tail,i/104)))
    for(const z of axles){
      for(let j=0;j<=34;j++)stations.add(z+.394*Math.cos(Math.PI*j/34))
      for(const s of sides){
        stations.add(z+s*.393998);stations.add(z+s*.39415)
      }
    }
    const zs=[...stations].sort((a,b)=>a-b)
    k.grid(m.paint,56,zs.length-1,(t,_u,_x,i)=>this.top(2*t-1,zs[i]))
    for(const s of sides){
      k.grid(m.paint,10,zs.length-1,(t,_u,_x,i)=>{
        const z=zs[i]
        return this.side(s,z,mix(this.top(1,z)[1],this.arch(z),t))
      })
      for(const z of axles){
        const wheel=(a:number,rad:number,deep:number):P=>{
          const zz=z-rad*Math.cos(a),y=.354+rad*Math.sin(a)
          return this.side(s,zz,y,deep)
        }
        k.grid(m.recess,44,4,(u,v)=>{
          const p=wheel(u*Math.PI,.392,-.39*v)
          p[1]-=.155*(v**2.9)*Math.sin(Math.PI*u)
          return p
        })
        k.grid(m.paint,44,3,(u,v)=>wheel(u*Math.PI,.394+.024*v,.005+.004*Math.sin(Math.PI*v)))
        k.line(m.split,range(44,t=>wheel(Math.PI*t,.39,-.003)),.006,5,false,1)
        for(const sign of sides){
          const zz=z+sign*.394
          k.panel(m.recess,[this.side(s,zz,.355),this.side(s,zz,.355,-.42),this.side(s,zz,.145,-.42),this.side(s,zz,.145)])
        }
      }
      // Deep rocker and end caps.
      k.box(m.carbon,[s*.902,.13,0],[.12,.071,1.82],.024)
      k.box(m.paint,[s*.952,.166,-.11],[.022,.047,1.49],.012)
      k.box(m.black,[s*.954,.126,.07],[.046,.031,1.76],.01)
      k.panel(m.carbon,[[s*.965,.124,-.89],[s*.977,.132,.895],[s*.998,.294,.94],[s*.987,.218,.54]])
    }
    k.box(m.recess,[0,.15,0],[1.31,.077,4.14],.025)
    k.box(m.black,[0,.206,0],[1.64,.12,1.85],.025)
    for(const end of [nose,tail]){
      k.grid(m.paint,64,8,(u,t)=>{
        const f=u*2-1,top=this.top(f,end),w=this.width(end)
        const y=mix(top[1],.14,t)
        const x=mix(w,this.edge(end,y),Math.abs(f)**3)*f
        return [x,y,this.zAt(end,Math.abs(f))]
      })
    }
  }
  private cabin(){
    const k=this.kit,m=this.m,gt=this.gt
    const frontEdge=gt?-.187:-.249, backEdge=this.aft
    const roofHeight=gt?1.203:1.147
    const roof=(t:number,z:number):P=>{
      const long=(z-frontEdge)/(backEdge-frontEdge)
      const a=Math.abs(t)
      return [t*(.592+.015*Math.sin(long*Math.PI)),
        roofHeight-.027*a*a-.024*a**6-.037*(2*long-1)**2,z+(.088-.15*long)*a*a]
    }
    const wind=(u:number,v:number):P=>{
      const base=this.top(.779*u,(gt?-1.12:-1.193)+.284*u*u)
      const p=lerp(base,roof(u,frontEdge),v)
      const bend=Math.sin(v*Math.PI)
      p[2]-=bend*(gt?.078:.045)
      p[1]+=bend*(.051-.026*u*u)+.005
      return p
    }
    k.grid(m.glass,34,18,(u,v)=>wind(2*u-1,v))
    k.line(m.black,range(28,t=>wind(t*2-1,0)),.016)
    k.line(m.black,range(28,t=>wind(t*2-1,1)),.012)
    k.grid(gt?m.paint:m.graphite,27,10,(u,v)=>roof(2*u-1,mix(frontEdge,backEdge,v)))
    const rearWindow=(t:number,v:number):P=>{
      const p=lerp(roof(t,backEdge),this.top(t*.56,gt?1.618:1.747,.012),v)
      p[1]+=.021*Math.sin(v*Math.PI)
      return p
    }
    k.grid(m.glass,24,14,(u,v)=>rearWindow(2*u-1,v))
    for(let i=1;i<6;i++){
      const v=.12+i*.135
      if(!gt)k.grid(m.carbon,18,2,(u,t)=>{
        const p=rearWindow(u*2-1,v+t*.085)
        return [p[0],p[1]+.007+t*.039,p[2]]
      })
      else k.line(m.graphite,range(16,t=>rearWindow(t*2-1,v)),.002)
    }
    for(const s of sides){
      // Flush A pillars with a recessed side-window gasket.
      const pillar=(u:number,v:number):P=>{
        const p=wind(s,v)
        return [p[0]+s*u*(.069-.016*v),p[1]+.012*Math.sin(u*Math.PI)-.029*u,p[2]+.052*u]
      }
      k.grid(m.paint,5,18,pillar)
      k.line(m.black,range(14,t=>wind(s,t)),.008)
      const bottom=(t:number)=>this.top(s*mix(.846,.792,t),mix(wind(s,0)[2]+.04,gt?1.03:1.13,t),.003)
      const rim=(t:number,u:number):P=>{
        const p=roof(s,mix(frontEdge,backEdge,t))
        return [p[0]+s*.053*u,p[1]-u*.035+Math.sin(u*Math.PI)*.009,p[2]+(.052-.035*t)*u]
      }
      k.grid(m.paint,20,4,rim)
      const sideGlass=(u:number,v:number):P=>{
        // Coons patch joining the pillar, door rail, roof edge and C pillar.
        const p=lerp(bottom(u),rim(u,1),v), a=lerp(bottom(0),rim(0,1),v), left=pillar(1,v)
        return [p[0]+(left[0]-a[0])*(1-u)+s*Math.sin(v*Math.PI)*.019*u,
          p[1]+(left[1]-a[1])*(1-u),p[2]+(left[2]-a[2])*(1-u)]
      }
      k.grid(m.glass,36,12,sideGlass)
      k.line(m.black,range(24,t=>sideGlass(t,0)),.014)
      k.line(m.black,range(24,t=>sideGlass(t,1)),.01)
      k.line(m.black,range(14,t=>sideGlass(0,t)),.009)
      k.line(m.black,range(14,t=>sideGlass(.817,t)),gt?.018:.026)
      k.grid(m.paint,14,12,(u,v)=>{
        const lower=this.top(s*mix(.792,.56,u),mix(gt?1.03:1.13,gt?1.618:1.747,u),.012)
        const p=lerp(lower,lerp(rim(1,1),roof(s,backEdge),u),v)
        p[1]+=Math.sin(Math.PI*u)*.05*v+Math.sin(Math.PI*v)*(.021+.05*u)
        return p
      })
      k.line(m.graphite,range(12,t=>sideGlass(1,t)),.017)
      k.line(m.black,range(13,t=>rearWindow(s,t)),.013)
      k.line(m.paint,range(12,t=>rim(t,.15)),.018)
      k.line(m.paint,range(18,t=>sideGlass(1,t)),.024)
      // Mirror stalk, housing, glossy rear glass and signal strip.
      const stem=sideGlass(.126,.07)
      k.pipe(m.black,stem,[s*.975,.882,-.514],.027,.021,8)
      k.pipe(m.paint,[s*.954,.862,-.51],[s*1.019,.893,-.495],.032,.033,8)
      k.orb(m.black,[s*1.018,.91,-.507],[.127,.055,.082],20)
      k.orb(m.paint,[s*1.022,.931,-.525],[.128,.043,.073],20)
      k.orb(m.chrome,[s*1.018,.913,-.448],[.103,.034,.018],16)
      k.pipe(m.lamp,[s*1.066,.915,-.592],[s*1.134,.914,-.558],.004,.003,6)
    }
    // Wipers lie low at the bottom of the screen.
    for(const s of sides)k.line(m.split,range(9,t=>wind(s*(.02+.7*t),.046+.01*t)),.006)
  }
  private doors(){
    const m=this.m,k=this.kit,gt=this.gt
    for(const s of sides){
      const a=(z:number,y:number,x=.004)=>this.side(s,z,y,x)
      const sidePlate=(mat:Material,pts:number[][],off:number)=>{
        const line=pts.map(([z,y,lift=0])=>a(z,y,off+lift))
        k.panel(mat,line)
        return line
      }
      k.line(m.black,[this.top(s*.811,-.83,.007),a(-.787,.64),a(-.796,.37),a(-.71,.226),
        a(-.63,.204),a(.318,.204),a(.524,.321),a(.632,.536),a(.63,.693),this.top(s*.855,.615,.005)],.0037)
      k.line(m.paint,range(26,t=>this.top(s*.952,mix(-.914,.88,t),.003)),.003)
      // Side blade and air inlets inset in the rear quarter.
      const cut=gt?[[.242,.274],[.446,.579],[.838,.711],[.886,.644],[.836,.445],[.65,.267]]:
        [[.043,.207],[.582,.574],[.898,.686],[.925,.56],[.844,.24],[.52,.199]]
      const lip=sidePlate(m.grille,cut,.026)
      k.bars(m.graphite,lip,.01,true)
      k.line(m.paint,lip.slice(0,3),.021)
      if(gt)k.line(m.paint,lip.slice(2),.025)
      else{
        sidePlate(m.carbon,[[.063,.195],[.363,.24],[.867,.498],[.842,.289],[.663,.181]],.046)
        sidePlate(m.paint,[[.17,.183],[.862,.248],[.827,.214],[.622,.164]],.052)
      }
      for(let i=0;i<3;i++)k.pipe(m.satin,a(.623+.055*i,.355,.05),a(.714+.051*i,.575,.05),.0034)
      k.pipe(m.black,a(.35,.622,.013),a(.507,.638,.013),.017,.011,8)
      k.pipe(m.paint,a(.345,.629,.024),a(.508,.645,.024),.009,.007)
      k.pipe(m.graphite,a(-.69,.443),a(-.69,.534),.018,.021,5)
      k.pipe(m.chrome,a(-.69,.46,.023),a(-.69,.523,.023),.006,.008)
      k.pipe(m.indicator,a(-1.909,.417),a(-1.825,.459),.009,.009)
    }
  }
  // Face points follow the rolled bumper instead of floating on a flat card.
  private face(z:number,x:number,h:number,lift:number):P{
    const t=Math.abs(x/this.width(z))
    return [x,h,this.zAt(z,t)+lift*Math.sign(z)]
  }
  private skirt(z:number,levels:number[][],mat:Material){
    this.kit.grid(mat,48,levels.length-1,(u,_v,_i,j)=>{
      const [w,h,d,dh]=levels[j],x=u*2-1
      return this.face(z,x*w,h+dh*x*x,d)
    })
  }
  private nose(){
    const m=this.m,k=this.kit,gt=this.gt
    this.skirt(nose,[[.95,.11,.082,.009],[.955,.139,.083,.013],[.935,.18,.022,.015],[.91,.188,-.03,.013]],m.carbon)
    this.skirt(nose,[[.91,.174,.046,.015],[.92,.216,.017,.019],[.904,.238,-.015,.013]],m.paint)
    this.skirt(nose,[[.313,.158,.096,.018],[.291,.285,.039,.068],[.262,.309,.025,.027]],m.grille)
    this.skirt(nose,[[.312,.155,.103,.02],[.39,.168,.098,.021]],m.black)
    for(const s of sides){
      const f=(x:number,y:number,d=.03)=>this.face(nose,s*x,y,d)
      const vent=[f(.31,.201,.069),f(.527,.373,.045),f(.882,.388,.023),f(.825,.213,.045)]
      // Subdivide a curved opening to keep the slanted corners flush.
      k.grid(m.grille,14,4,(u,t)=>lerp(
        f(mix(.31,.825,u),.201+u*.012,.066),f(mix(.527,.882,u),.373+u*.015,.033),t))
      k.bars(m.black,vent,.016,true)
      k.bars(m.paint,[f(.285,.183,.084),f(.519,.388,.071),f(.867,.411,.033)],.02)
      k.panel(m.carbon,[f(.316,.173,.078),f(.575,.351,.072),f(.52,.234,.074)])
      for(let i=0;i<3;i++){
        const x=.595+i*.083
        k.pipe(m.graphite,f(x,.235,.092),f(x+.04,.36,.07),.006,.007)
      }
      k.panel(m.black,[f(.82,.142,.063),f(.963,.188,.063),f(.919,.361,.035),f(.87,.263,.049)])
      k.line(m.paint,[f(.811,.17,.086),f(.923,.194,.065),f(.9,.348,.039)],.018)
      // Headlamps: a sculpted smoked recess, metal reflectors and three
      // light guides. Each strip is traced on the actual fender surface.
      const lens=(u:number,v:number,lift=.007):P=>{
        const a=gt?.55:.435
        const x=mix(mix(a,.885,v),mix(gt?.78:.865,.964,v),u)
        const z=mix(-2.225+.036*v,(gt?-1.76:-1.87)+.047*v,u)
        return this.top(x*s,z,lift)
      }
      k.grid(m.black,16,12,(u,v)=>lens(u,v,.01))
      for(const edge of [0,1]){
        k.line(m.graphite,range(12,t=>lens(t,edge,.01)),.007)
        k.line(m.graphite,range(10,t=>lens(edge,t,.009)),.005)
      }
      for(let i=0;i<3;i++){
        const u=.3+i*.152
        const p=lens(u,.72,.016)
        k.orb(m.chrome,p,[.032,.025,.029])
        k.orb(m.lamp,[p[0],p[1]+.012,p[2]-.013],[.024,.016,.022])
      }
      const led=(pts:P[],size=.009)=>{
        k.line(m.lamp,pts,size,7)
        k.line(m.lightCore,pts,size*.48,5)
      }
      if(gt){
        led(range(14,t=>lens(.06+.82*t,.175,.02)),.012)
        for(let i=0;i<4;i++)led(range(5,t=>lens(.33+i*.144+.053*t,.32+.24*t,.021)),.005)
      }else{
        led(range(10,t=>lens(.064,.06+.85*t,.019)),.012)
        led(range(14,t=>lens(.065+.86*t,.13,.018)),.009)
        led(range(6,t=>lens(.15+.34*t,.17+.26*t,.018)),.007)
      }
      // Bonnet panel gaps and inset extractors.
      k.line(m.split,range(26,t=>this.top(s*mix(.435,.684,t),mix(-2.209,-1.107,t),.004)),.0037)
      const hole=(u:number,v:number,lift=.009)=>this.top(s*mix(.229+.208*u,.392+.12*u,v),mix(-1.965,-1.47,u)+.032*v,lift)
      if(!gt){
        k.grid(m.grille,14,6,(u,v)=>hole(u,v))
        for(let i=0;i<4;i++)k.line(m.carbon,range(7,t=>hole(.224+.174*i,t,.014)),.008)
      }else{
        k.line(m.graphite,range(15,t=>this.top(s*(.276+.07*t),-1.89+.3*t,.006)),.012)
      }
      k.line(m.chrome,[this.top(s*.046,-2.151,.012),this.top(s*.009,-2.201,.012)],.007)
    }
    k.line(m.black,range(25,t=>this.top(.435*(t*2-1),-2.209,.003)),.003)
  }
  private stern(){
    const m=this.m,k=this.kit,gt=this.gt
    // Rear diffuser, stone guard, and engine cooling mesh.
    this.skirt(tail,[[.957,.119,.082,.012],[.955,.154,.087,.011],[.942,.287,.064,.029],[.933,.441,.012,-.026]],m.carbon)
    this.skirt(tail,[[.94,.426,.047,-.027],[.958,.471,.043,.033],[.933,.54,.016,.005]],m.paint)
    this.skirt(tail,[[.772,.456,.062,.072],[.895,.573,.055,.003],[.966,.713,.039,.006],[.907,.761,.041,-.023]],m.grille)
    this.skirt(tail,[[.962,.735,.063,0],[.975,.76,.064,.012],[.961,.821,.026,.007],[.934,.832,-.063,0]],m.paint)
    this.skirt(tail,[[.933,.825,.057,.013],[.95,.847,.043,.009],[.943,.845,-.089,.004]],m.carbon)
    for(let i=-4;i<=4;i++){
      const x=i*.184,z=this.zAt(tail,x/this.width(tail))
      k.box(m.graphite,[x,.16,z+.008],[.017,.143,.28],.006,[-.219,0,0])
    }
    for(const side of sides){
      const tuck=(h:number,dx:number,dz:number):P=>[side*(.969+dx),h,tail-.1+dz]
      k.panel(m.carbon,[tuck(.139,-.076,-.335),tuck(.273,-.005,-.12),tuck(.482,.021,-.014),
        tuck(.407,-.012,.077),tuck(.143,-.065,.091)])
      k.grid(m.paint,7,8,(u,v)=>{
        const h=mix(.273,.737,v), t=Math.PI*u*.5
        const p=this.side(side,tail-.045,h,.002)
        return [p[0]+side*(.008*Math.sin(v*Math.PI)-.088*(1-Math.cos(t))),h,p[2]+.105*Math.sin(t)]
      })
    }
    const plate=.432
    k.box(m.black,[0,plate,tail+.057],[.504,.144,.052],.014)
    k.grid(m.plate,1,1,(u,v)=>[(u-.5)*.478,plate+(v-.5)*.111,tail+.085])
    k.line(m.black,range(36,t=>this.face(tail,(t-.5)*1.87,.667,.046)),.055)
    k.line(m.taillight,range(22,t=>this.face(tail,(t-.5)*.57,.669,.109)),.005)
    for(const s of sides){
      const f=(x:number,y:number,d=.081)=>this.face(tail,s*x,y,d*.81)
      const strip=(mat:Material,a:number[],b:number[],d:number,r:number)=>{
        k.line(mat,range(9,t=>f(mix(a[0],b[0],t),mix(a[1],b[1],t),d)),r,7,false,1)
      }
      if(!gt){
        for(let i=0;i<3;i++){
          const x=.271+i*.209
          const points=[[x,.653],[x+.049,.701],[x+.226,.701],[x+.167,.655],[x+.045,.622]]
          for(let t=1;t<=4;t++){
            const a=points[t-1],b=points[t]
            strip(m.reflector,a,b,.11,.022)
            strip(m.taillight,a,b,.132,.0115)
            strip(m.innerTail,a,b,.14,.005)
          }
        }
      }else{
        for(const x of [.468,.767]){
          const loop=(d:number,rad:number,mat:Material,t:number)=>{
            const p=range(28,u=>f(x+Math.cos(2*Math.PI*u)*rad,.634+Math.sin(2*Math.PI*u)*rad,d))
            k.line(mat,p.slice(0,-1),t,7,true,1)
          }
          const p=f(x,.634,.098)
          k.pipe(m.black,[p[0],p[1],p[2]-.06],p,.137,.128,36)
          loop(.129,.103,m.reflector,.026)
          loop(.149,.104,m.taillight,.015)
          loop(.155,.094,m.innerTail,.006)
          loop(.143,.058,m.taillight,.006)
        }
      }
      k.pipe(m.chrome,f(0,.655,.13),f(.054,.695,.13),.006,.008)
      k.pipe(m.chrome,f(.026,.636,.13),f(.074,.673,.13),.006,.008)
      strip(m.reflector,[.71,.396],[.88,.425],.086,.021)
      strip(m.taillight,[.705,.395],[.885,.427],.102,.007)
      for(const x of gt?[.595,.758]:[.51,.687]){
        const tip=f(x,.288,.105)
        const port=(d:number):P=>[tip[0],tip[1],tip[2]+d]
        k.pipe(m.black,port(-.155),port(-.014),.101,.083,24)
        k.pipe(m.chrome,port(-.083),tip,.082,.074,28,true)
        k.pipe(m.recess,port(-.018),port(.001),.079,.075,24)
        k.pipe(m.satin,port(0),port(.004),.064,.065,24,true)
        k.pipe(m.recess,port(.002),port(.005),.06,.057,24)
      }
      k.line(m.split,range(18,t=>this.top(s*.684,mix(1.03,2.133,t),.007)),.003)
      // Cooling louvers on the upper deck.
      for(let i=0;i<6;i++){
        const z=1.787+i*.049
        k.line(m.graphite,range(12,t=>this.top(s*(.06+.51*t),z,.011)),.012,5,false,1)
      }
      if(!gt)for(let i=0;i<5;i++)k.line(m.split,range(9,t=>this.top(s*(.68+.11*t),1.228+i*.064+.072*t,.009)),.009)
    }
  }
}
