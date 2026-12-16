import * as zlib from "node:zlib";

export type Glyph = [number, number[]];

const GLYPHS = [
  "c-q}rS#sMj484l-)gMIzm5$@&C)2t{wl-<Aw!K-e&|~!^i7m+jNN^J=Cew&|kTo%h2aq5Le`=SFLV(%;#1R$2SAnAdP(HE!3ljmI",
  "2?FR<eclnG%5#hyZ_CpZ!n<&#b?TC)oYOilCs8DPHJ;Fyo=`2oi2Wel7)(H#ko#2n_$F``n@n!0ZKfEYp1}p!D{qp<Ih1!buGqQN",
  "s?#EdLM{f-R<UblB%1o7kFnDxtFC{Mm>M2$FE@>E20(_}H3C=Y%07Qg0RU;DRK&dQ=1^}CNoe~rjcEkM1<O8>e<L_07IOw)cMR&O",
  "Ew4GhwVQrP4sMj>&X`Ca*gEt-pzQ&OMdx||@H}vn-1wu^erlOwZy&VAtZ;$B5ju48-DciY<`D6-_<Mo8(38Y#7_!0tD5rI1wz{t5",
  "utX3zR(J2rOSo18P+WtE+;{gmQ(hDO8+6X)^AJJC6|SVyb2i{AKPIJ;?>Lk_l_kcLB^>rJaG<>KWj8(d=>_<=;`tK+M;a29&Y0Pd",
  "JAdLP`RR4=RA&&E*lJeRZUSproXW4Hxhm1bfEku0e*8{9^|v_2W6RMB#H=7{<FfS5*}#99)pfDMdj3@c6x@M6X3J*gok4y(tCCC#",
  "r8J9<6AbC7Adm{B2_(X(GSE|Bd})75g@uzl%A81x$638sn%+AK{_(C_&YMc71i*MQ$9dP%TMABWmHX!;$HB6cvrdX|DjfL^H;wj6",
  "yCQ1H`c-{cvC<`WZM|)3*C76?PM3{cSE+>JDXjF})~hB?lK^H_vrOnzDgqrO6@&L(`i40x@oTV90g`g4m@MnxpTF&**}i8tS`cig",
  "e_y{*yT_(!^a9uO1q%",
].join("");

const B85 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz!#$%&()*+-;<=>?@^_`{|}~";

function b85(s: string): Buffer {
  const fill = (5 - (s.length % 5)) % 5;
  const text = s + "~".repeat(fill);
  const out = Buffer.alloc((text.length / 5) * 4);
  for (let i = 0, o = 0; i < text.length; i += 5, o += 4) {
    let n = 0;
    for (let j = 0; j < 5; j++) n = n * 85 + B85.indexOf(text[i + j]);
    out.writeUInt32BE(n >>> 0, o);
  }
  return out.subarray(0, out.length - fill);
}

export function glyphs(): Map<string, Glyph> {
  const raw = zlib.inflateSync(b85(GLYPHS)).toString("utf8");
  const font = new Map<string, Glyph>();
  for (const t of raw.split(" ")) {
    if (!t) continue;
    const [n, data] = t.slice(1).split(".");
    font.set(t[0], [parseInt(n, 16), data.split(",").map((v) => parseInt(v, 16))]);
  }
  font.set(" ", [10, []]);
  return font;
}
