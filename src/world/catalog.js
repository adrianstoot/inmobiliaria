// The first three columns also form the complete room presets.
// Prices are illustrative increments for the complete finish, in euros.
export const styles=['Sintra','Noir','Mediterráneo']
function group(title,targets,rows){
  return {title,targets,options:rows.map(([key,color,name,price])=>({key,color,name,price}))}
}
export const catalog={
  suelo:group('Suelo',['floorOak'],[
    ['oak',0xfff9ef,'Roble natural',0],
    ['smoked',0xb4a69e,'Madera ahumada',4200],
    ['pale',0xfff7e9,'Roble claro',2650],
    ['travertine',0xfff8ea,'Travertino',6900]
  ]),
  paredes:group('Paredes',['accentWall','plaster'],[
    ['travertine',0xfffdfb,'Travertino',0],
    ['render',0xb3b6b8,'Hormigón gris',1750],
    ['limewash',0xfffdf5,'Cal marfil',1150],
    ['clay',0xebb89c,'Arcilla',2050]
  ]),
  sofa:group('Sofá',['boucle'],[
    ['boucle',0xfff5e5,'Lana cruda',0],
    ['weave',0xa69f94,'Sarga carbón',480],
    ['linen',0xf3b599,'Algodón rosa',650],
    ['leather',0xc39c86,'Piel coñac',1850]
  ]),
  madera:group('Carpintería',['walnut'],[
    ['walnut',0xfff6ee,'Nogal',0],
    ['smoked',0x987c67,'Madera tostada',3300],
    ['pale',0xf9ebd2,'Roble claro',2100],
    ['oak',0xdcbea2,'Roble miel',1650]
  ]),
  piedra:group('Encimeras y mesa',['counter','wallTravertine'],[
    ['travertine',0xfffdfb,'Travertino',0],
    ['dark',0x9d9793,'Bardiglio',2450],
    ['slab',0xfff9ed,'Tavera',1800],
    ['render',0xafa99c,'Cemento',1150]
  ]),
  hogar:group('Chimenea',['hearthStone'],[
    ['ledge',0xf3eddf,'Piedra natural',0],
    ['dark',0x999791,'Bardiglio',1650],
    ['clay',0xffd5bd,'Arcilla',950],
    ['limestone',0xfff6e1,'Caliza',1200]
  ]),
  cama:group('Ropa de cama',['duvet','linenSheet'],[
    ['linen',0xfffaf3,'Algodón',0],
    ['boucle',0xdbd6d3,'Lana perla',720],
    ['linen',0xf4ceb9,'Algodón arena',350],
    ['weave',0xcacdd4,'Sarga gris',550]
  ]),
  cojines:group('Cojines',['linenClay'],[
    ['boucle',0xcb9e77,'Camel',0],
    ['weave',0x89837a,'Grafito',180],
    ['boucle',0xb8674b,'Teja',230],
    ['boucle',0x738173,'Salvia',240]
  ]),
  bano:group('Baños',['slab','slabDark'],[
    ['travertine',0xfffdfb,'Travertino',0],
    ['dark',0xbfb8b1,'Bardiglio',5100],
    ['slab',0xfff9ed,'Tavera',3400],
    ['render',0xc6beb5,'Microcemento',2100]
  ])
}
export const total=choices=>Object.entries(catalog).reduce((sum,[k,g])=>sum+g.options[choices[k]].price,0)
export const euros=n=>new Intl.NumberFormat('es-ES',{useGrouping:'always'}).format(n)+' €'
