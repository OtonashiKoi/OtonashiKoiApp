// The slot in each row is part of the permanent inventory ID. Keep common,
// uncommon and rare in this order, including when a display name changes.
globalThis.MonsterMaterials=(()=>{
  const rows=[
    [0,"小史(小)",["史萊姆凝膠","gel","sky"],["小史水珠","drop","blue"],["初露珍珠","orb","pearl"]],
    [2,"蘑菇怪",["蘑菇傘","cap","red"],["菇菇孢子","seeds","butter"],["朝霞菌種","orb","rose"]],
    [3,"小史(中)",["濃稠史萊姆膠","gel","blue"],["彈力膠珠","orb","sky"],["深藍晶核","crystal","blue"]],
    [5,"甲蟹",["甲蟹殼片","plate","coral"],["甲蟹大螯","pincer","red"],["潮汐蟹珠","orb","aqua"]],
    [6,"牙牙狼",["牙牙狼粗毛","tuft","ash"],["狼牙","fang","ivory"],["裂岩狼爪","claws","steel"]],
    [7,"巨巨",["巨巨石屑","rocks","stone"],["門柱青苔","tuft","moss"],["刻印門楣","tablet","stone"]],
    [8,"黑暗弓手",["黑羽箭翎","feather","night"],["暗鋼箭鏃","tip","steel"],["暮影弓弦","coil","purple"]],
    [9,"米拉桑(B)",["米拉桑的袖扣","medal","brass"],["風衣襟片","cloth","sand"],["月紋領針","medal","ice"]],
    [10,"林地妖靈(樹樹)",["樹樹嫩葉","leaf","lime"],["妖靈花粉","seeds","rose"],["林間靈露","drop","jade"]],
    [11,"森林古樹",["古樹皮","tablet","bark"],["年輪木片","log","sand"],["千年樹脂","gel","amber"]],
    [12,"暗夜獵豹",["夜豹斑皮","hide","night"],["夜豹利爪","claws","slate"],["夜視貓眼石","orb","lime"]],
    [13,"森林巫師",["巫師草藥","leaf","moss"],["魔藥殘液","bottle","purple"],["森語咒頁","scroll","jade"]],
    [14,"森林盜賊",["盜賊頭巾","cloth","red"],["開鎖銅針","key","copper"],["密林藏寶圖","scroll","sand"]],
    [15,"森林之獸",["苔蘚獸皮","hide","moss"],["鹿背靈菇","cap","coral"],["森王鹿角","antler","amber"]],
    [16,"中金(稀)",["蜜金凝膠","gel","gold"],["日暈星環","coil","amber"],["紅寶石王冠","crown","coral"]],
    [18,"小史",["水藍軟膠","gel","aqua"],["澄澈水滴","drop","sky"],["湧泉晶簇","crystal","aqua"]],
    [19,"哥布",["哥布皮革","hide","bark"],["燻黑木炭","rocks","night"],["哥布火種","flame","coral"]],
    [20,"小狼",["小狼絨毛","tuft","ivory"],["月牙乳齒","fang","ice"],["銀月狼尾","tuft","ice"]],
    [21,"石頭",["粗糙石塊","rocks","ash"],["石英碎晶","crystal","pearl"],["大地石心","orb","copper"]],
    [22,"大史(B)",["王室水凝膠","gel","ice"],["大史披風緞帶","cloth","purple"],["碧海王冠","crown","blue"]],
    [23,"小金(稀)",["金色膠珠","orb","gold"],["星砂","seeds","gold"],["晨星冠飾","medal","gold"]],
    [24,"青草地精",["青草芽","leaf","jade"],["地精草繩","coil","moss"],["四葉幸運草","clover","lime"]],
    [25,"綠野狼",["綠野狼皮","hide","jade"],["草原狼爪","claws","ivory"],["翠風狼牙","fang","jade"]],
    [26,"廢墟蠍兵",["蠍兵甲片","plate","bark"],["蠍尾毒針","tip","purple"],["廢墟鐵螯","pincer","steel"]],
    [27,"毒霧蜘蛛",["黏蛛絲","coil","pearl"],["毒霧腺囊","drop","purple"],["劇毒蛛牙","fang","lime"]],
    [28,"古城弓手",["古城箭羽","feather","ash"],["鏽蝕箭頭","tip","copper"],["王家射手勳章","medal","blue"]],
    [29,"古城法師",["法師殘卷","scroll","slate"],["星墨瓶","bottle","blue"],["秘法晶簇","crystal","purple"]],
    [30,"古城刺客",["刺客面紗","cloth","night"],["淬毒短刃","blade","jade"],["暗門鑰匙","key","slate"]],
    [31,"石像鬼",["石翼碎片","feather","stone"],["石像鬼斷角","fang","slate"],["石化魔眼","orb","red"]],
    [32,"詛咒祭司",["祭司袍角","cloth","slate"],["詛咒符卷","scroll","purple"],["不滅魂火","flame","violet"]],
    [33,"城堡魔像(B)",["魔像重甲","plate","steel"],["城堡封印石","tablet","violet"],["魔像動力核心","crystal","amber"]]
  ];
  // Each stamp has a solid silhouette, a shadow plane and a highlight.
  const stamps={
    gel:["M2 15L6 9L10 8L13 4L18 7L21 12V17L18 20H5L2 18Z","M3 15L7 17H15L19 13L18 9L21 12V17L18 20H5L3 18Z","M6 12L9 9H12V11L8 14H6ZM14 6H16V8H14Z"],
    drop:["M12 2L19 12V17L15 21H9L5 17V12Z","M6 16L10 18L15 16L17 12L14 6L19 12V17L15 21H9Z","M8 12L12 7L11 12L8 15Z"],
    orb:["M8 3H16L21 8V16L16 21H8L3 16V8Z","M4 14L9 17H14L18 13V7L21 9V16L16 21H8Z","M6 9L9 6H13V8L9 11H6ZM14 16H17V18H14Z"],
    cap:["M2 11L8 4H16L22 11V15L15 16L17 20H7L9 16L2 15Z","M2 12H16L19 9L22 11V15L15 16H8L2 15Z","M6 10L9 6H12V9H10V11H6ZM15 8H18V11H15ZM10 16H14V19H10Z"],
    seeds:["M2 14L6 10H8L9 6L14 3L17 5V10H20L22 16L17 20H6L2 18Z","M3 16L8 17L11 14L8 11L13 12L17 9L14 15L16 17L21 14L22 16L17 20H6Z","M5 13H9V15H5ZM11 7L14 5V9H11ZM16 13H19V15H16Z"],
    crystal:["M3 10L8 11L10 6L15 2L18 6L17 13L22 11L19 18L12 22L5 19Z","M8 11L10 17L15 6L18 6L14 17L20 13L17 18L12 22L5 19L3 12Z","M10 7L15 3L12 11H10ZM5 12L8 14L7 17Z"],
    plate:["M2 8L12 3L21 7L19 16L12 22L5 17Z","M4 10L12 14L21 8L19 16L12 22V17L5 14Z","M5 8L12 5L16 7L11 9L8 11ZM16 13H18V15H16Z"],
    pincer:["M18 3L13 9L16 13L21 7V14L16 19L11 18L7 22L2 17L6 13V9L10 5Z","M3 17L7 18L10 15L16 16L21 11V14L16 19L11 18L7 22Z","M8 9L11 6H14L10 10V13H8Z"],
    tuft:["M2 15L9 7L19 3L17 10L22 8L18 16H21L12 21L5 20Z","M3 16L8 18L18 13L13 18L20 16L12 21L5 20Z","M5 14L10 8L16 6L9 13ZM12 13L18 10L14 14Z"],
    fang:["M3 20L10 13L11 5L14 3L21 6L19 13L12 19L4 21Z","M5 20L14 15L17 9L11 7L12 5L21 7L19 13L12 19Z","M7 17L11 12L12 8L14 9L12 14Z"],
    claws:["M2 17L6 5L10 6L12 3L17 5L21 8L19 15L13 21L15 13L6 21L8 13Z","M3 15L7 7L10 7L8 12ZM8 18L15 6L17 7L15 12ZM14 20L20 9L19 15Z","M6 6H9V8H6ZM11 5H14V7H11Z"],
    rocks:["M2 17L4 11L8 10L11 4H17L21 9L19 17L14 20H5Z","M3 16L8 15L10 11L16 12L20 8L19 17L14 20H5Z","M5 13H8V15H5ZM10 9L12 6H17L15 9Z"],
    tablet:["M3 6L16 3L21 8L18 19L7 21L3 17Z","M4 16L15 15L17 5L21 8L18 19L7 21Z","M5 7L14 5V7L10 8L9 13H7L8 9L5 10Z"],
    feather:["M3 21L7 15L6 10L11 5L21 3L19 11L15 12L17 14L12 17L8 16L4 22Z","M7 16L18 6L14 11L19 10L15 12L17 14L12 17Z","M8 11L12 6L16 5L9 13Z"],
    tip:["M2 19L9 12L4 10L21 3L15 20L12 15L5 22Z","M10 14L20 5L15 20L12 15L5 22L4 20Z","M8 10L18 6L12 11Z"],
    coil:["M2 13L5 6L14 3L20 7L22 14L17 20L8 21L3 18ZM7 13L10 16L16 14L15 9L10 9Z","M3 15L8 18L17 16L21 10L22 14L17 20L8 21L3 18Z","M5 10L8 6L14 5L15 7L9 8L6 12Z"],
    medal:["M4 4H20L16 10L20 14L16 20L12 22L5 18V12L8 10Z","M5 5H9L12 9L16 5H19L16 10H8ZM6 16L12 18L18 13L20 15L16 20L12 22L6 18Z","M12 10L14 13L17 14L14 15L12 18L11 15L8 14L11 13Z"],
    cloth:["M2 9L9 4L21 7L17 17L19 21L10 18L5 20L7 12Z","M3 9L10 7L14 9L9 15L18 13L17 17L19 21L10 18L5 20L7 12Z","M5 8L9 5L18 7V9L9 7Z"],
    leaf:["M3 20L7 15L5 10L10 5L21 3L19 14L14 18L8 17L5 22Z","M7 17L20 5L16 11L19 10V14L14 18L8 17Z","M7 11L11 6L16 6L9 13Z"],
    log:["M2 11L13 3L19 5L22 12L12 20H6L2 16Z","M2 12L10 8L15 12L20 8L22 12L12 20H6L2 16Z","M4 13L8 10L12 12V16L8 18L5 16L7 13H10V15H8L9 16L11 15V13L8 12L5 14ZM10 7L14 4L17 6L12 9Z"],
    hide:["M2 6L7 3L12 6L17 3L22 6L18 12L21 18L15 21L12 18L7 21L3 18L6 12Z","M4 18L10 13L14 16L19 10L18 13L21 18L15 21L12 18L7 21Z","M5 6L8 5L11 7L8 9ZM11 10H14V13H11ZM15 8L18 5L19 8Z"],
    bottle:["M8 3H16V7H15V10L20 14V19L17 21H7L4 18V14L9 10V7H8Z","M8 5H16V7H8ZM5 16L11 18L17 16L16 11L20 14V19L17 21H7Z","M9 4H14V5H9ZM7 14L11 10L10 15H7Z"],
    scroll:["M3 7L7 3L21 6L18 17L20 21L5 18L7 9Z","M3 7L7 5L20 8L19 10L7 8ZM6 15L18 17L20 21L5 18Z","M7 4L20 6L18 8L6 6ZM10 10L16 11V13L10 12Z"],
    key:["M2 18L11 10V5L15 2L21 5V11L17 14L13 13L9 17L11 19L8 22L5 20L3 21ZM14 7V10H18V6H15Z","M3 21L12 12L16 13L20 10L17 14L13 13L9 17L11 19L8 22L5 20Z","M5 16L11 10L12 11L7 17ZM12 7L15 4H18L14 6L13 9Z"],
    antler:["M4 21L9 14L4 10L3 5L7 9L11 10L10 2L14 6V10L18 8L21 4V11L15 14L12 19L7 22Z","M5 20L11 15L12 11L20 8L21 11L15 14L12 19L7 22Z","M11 4L14 7V10H12ZM6 18L10 13L11 15Z"],
    crown:["M2 6L8 10L12 3L16 10L22 6L19 19H5Z","M3 10L8 14L12 8L16 14L21 10L19 19H5Z","M5 15H19V17H5ZM10 11L12 8L14 11L12 14Z"],
    flame:["M4 16L5 9L9 12L13 2L17 10L20 7V16L15 21H9Z","M4 16L10 17L15 7L17 13L20 10V16L15 21H9Z","M8 17L11 15L13 11L15 17L12 20Z"],
    clover:["M3 20L9 14L5 15L2 11L5 8H9L8 4L12 2L15 5L14 9L18 6L22 10L19 14H14L17 17L14 21L10 19V15L5 22Z","M5 14L12 11L15 6L14 10L21 9L19 14H14L17 17L14 21L11 16L12 13Z","M4 10H8V12H4ZM10 5H13V8H10ZM16 9H19V11H16Z"],
    blade:["M2 20L7 14L4 10L7 9L10 11L15 4L22 2L20 9L13 15L15 18L12 20L9 17L5 22Z","M3 21L9 14L12 14L21 4L20 9L13 15L15 18L12 20L9 17L5 22Z","M10 11L16 5L20 4L12 13Z"]
  };
  const palettes={
    sky:["70c5ff","3568c6"],blue:["6498ff","3039a5"],pearl:["fce3ed","ab88bc"],
    red:["ec5451","9b2737"],butter:["ffe29d","c08b47"],rose:["ff99bc","bf425e"],
    coral:["ff9069","c34030"],aqua:["72ebed","167da9"],ash:["b2aebb","605a76"],
    ivory:["fff0c9","cf9970"],steel:["acc5db","45627e"],stone:["b6ac92","79654e"],
    moss:["9fa63e","516035"],night:["716586","39334f"],purple:["b986ee","6239a2"],
    brass:["efbb66","ad6427"],ice:["bef5ff","689cce"],sand:["f6c78a","b57343"],
    lime:["ace55f","5c992f"],jade:["54d49e","267159"],bark:["b87546","704534"],
    amber:["f39432","ab4117"],gold:["ffcf2b","d47d0b"],copper:["d28c6e","904b36"],
    slate:["8996b9","3d4665"],violet:["985bf6","512499"]
  };
  function icon(shape,palette){
    const [base,shadow,shine]=stamps[shape], [mid,dark]=palettes[palette];
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" shape-rendering="crispEdges">'+
      '<path fill="#'+mid+'" fill-rule="evenodd" stroke="#31233a" stroke-width="2" stroke-linejoin="round" d="'+base+'"/>'+
      '<path fill="#'+dark+'" d="'+shadow+'"/><path fill="#fffded" d="'+shine+'"/></svg>';
    return 'data:image/svg+xml,'+encodeURIComponent(svg);
  }
  return Object.fromEntries(rows.map(([key,monster,...materials])=>[key,
    materials.map(([name,shape,palette],i)=>({
      id:"produce-"+key+"-"+i,name,monster,
      get icon(){return icon(shape,palette);}
    }))
  ]));
})();
