// Proposed quote estimates, not measurements. Admin must confirm the packed order
// before buying postage. These defaults never overwrite saved shipping settings.
export function keepsakesShippingPreset(){return {
 enabled:false,
 origin:{name:'The Lola Booth',address1:'6301 North Sheridan Rd',address2:'Apt 8B',city:'Chicago',state:'IL',zip:'60660',country:'US',phone:'+17732402744',email:'info@thelolabooth.com'},
 services:['usps_ground_advantage'],
 profiles:[
  {id:'padded-small',name:'Padded envelope · estimated',products:['keychain','magnet'],length:10,width:6,height:1,emptyWeightOz:1,unitWeightOz:3,capacity:4},
  {id:'padded-print',name:'Rigid-backed padded envelope · estimated',products:['jacketed-print'],length:10,width:6,height:1,emptyWeightOz:2,unitWeightOz:4,capacity:4},
  {id:'boxed-acrylic',name:'Cushioned acrylic box · estimated',products:['acrylic-display'],length:10,width:8,height:4,emptyWeightOz:6,unitWeightOz:18,capacity:1},
  {id:'boxed-frame',name:'Cushioned frame box · estimated',products:['framed-photo'],length:12,width:10,height:4,emptyWeightOz:8,unitWeightOz:24,capacity:1}
 ]};}
