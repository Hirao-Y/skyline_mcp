// 入力の手引きの日本語版。guide_en.js とサイトの「入力の書き方」とそろえること。
export const GUIDE_JA = `# SKYLINE の入力の書き方（schema_version 3）

SKYLINE は、直方体の建屋のまわりのスカイシャイン線量率を、線ビーム応答関数の方法で計算する。
入力は YAML で書く。綴りの誤りで結果が黙って変わらないように、知らない項目はエラーになる。

## 全体の形
\`\`\`yaml
schema_version: 3            # 必須
title: "表題"
rng_seed: 2001               # 乱数の種（既定 2001）
units: {length: m, wall_thickness: cm, energy: MeV, density: g/cm3}   # これが既定（省略可）
model: {...}                 # 計算の設定（省略可、下を参照）
mc: {...}                    # 統計の設定（省略可、下を参照）
cases:                       # 1 つ以上
  - title: "ケースの表題"
    building: {...}
    source: {...}
    detector: {...}
\`\`\`
- units.length: m | cm | ft。入力の中の**すべての長さ**（建屋の範囲、位置、区切りの寸法）に効く。
- units.wall_thickness: cm | mm | m | in。壁の厚さだけに効く。

## 建屋（直方体。bounds は部屋の内のり。床が z の下端、屋根が上端）
\`\`\`yaml
building:
  bounds: {x: [-2, 2], y: [-2, 2], z: [0, 4]}
  uniform: {material: concrete, thickness: 300}   # 6 面の既定
  walls:                                          # 面ごとの上書き
    roof: {material: concrete, thickness: 30}
    x_max: void                                   # 開口
\`\`\`
- 面の名前: x_min、x_max、y_min、y_max、floor、roof。
- 材料: concrete（2.10 g/cm3）、iron（7.80 g/cm3）、void（開口）。
- 壁のデータがある厚さは、コンクリート 2〜250 cm、鉄 0.2〜60 cm。これより薄い壁は最も薄い厚さの値で計算し、
  警告 WALL_THINNER_THAN_DATA が出る（過小評価の恐れ）。
- 1 つの面を区切って、材料や厚さの違う部分（窓、扉）を作れる: \`sections\`。例題 07 とスキーマを参照。
  開口は、放射線が壁の内面に当たる位置で判定し、壁の厚さ方向の奥行きは考えない（安全側）。
- 地面より下へは放射線は出ていかないものとして扱う。床は室内の反射には寄与する。

## 線源
\`\`\`yaml
source:
  particle: gamma              # gamma（光子）または neutron（中性子）
  n_angle_histories: 20000     # エネルギー履歴 1 つあたりの角度履歴
  n_energy_histories: 10       # スペクトルの区間 1 つあたりのエネルギー履歴（10 以上）
  spectrum: {energies: [1, 1.5], cpd: [0, 1], total_intensity: 1}
  points:
    - {intensity_fraction: 1, position: [0, 0, 1]}
\`\`\`
- エネルギーは 20 MeV まで。中性子線源では、空気と壁で生じる二次光子も同時に計算される。
- スペクトルの書き方は 3 通り: (1) 区間の境界と累積確率と全強度（毎秒）、
  (2) \`energies\` と \`intensities\` と \`interpolation: histogram\`、(3) 線スペクトル \`lines: [{energy, intensity}]\`
  （例: Co-60 は 1.173 MeV と 1.332 MeV、強度は毎秒）。
- 代表的な線源スペクトル（中間貯蔵施設の金属キャスクの光子・中性子）は skyline_get_source_spectrum で得られる。
- 線源点は複数書ける。intensity_fraction は点どうしの強度の比。体積線源・面線源・線線源は
  \`templates\`（uniform、gauss、cylinder、plane、line）で点の集まりとして作れる（スキーマを参照）。
- 計算時間はスペクトルの区切りの数にほぼ比例する。

## 検出点
\`\`\`yaml
detector:
  dose_types: [eff_AP, H10]    # 省くと eff_AP と H10
  positions:
    - {name: X100, position: [100, 0, 1]}
\`\`\`
- 線量の種類: eff_AP、eff_ISO（実効線量、ICRP Publication 116）、H10（周辺線量当量 H*(10)、ICRP Publication 74）、
  air_kerma（空気カーマ、光子のみ）、skin、lens（皮膚、眼の水晶体の吸収線量）、all（すべて）。
- 安全係数は水平距離 100〜2000 m で確かめてある（範囲の外では警告 OUTSIDE_VERIFIED_DISTANCE）。

## 結果を左右する設定（優先順位: コマンド行 > ケースの中 > 入力の先頭 > 既定）
\`\`\`yaml
model:
  room_order: 8          # 室内の反射で追う壁との相互作用の回数。確認済みの値は 8
  safety_factor: true    # 宣言された安全係数 F（既定で入っている）
  enclosure_floor: true  # 側壁が線源を囲むときの F の下限
mc:
  tolerance: 0.05        # 全検出点の合計の相対誤差がこれ以下になるまで回を重ねて平均する
  max_rounds: 20
air_density: 0.001205    # g/cm3（既定。データを作った密度）
\`\`\`
- safety_factor と enclosure_floor は、利用者がはっきり求めない限り入れたままにする。外したときは、そのことを結果と
  一緒に伝える。room_order も、求められない限り 8 より下げない。

## 結果を説明するときの用語（敷地境界線量の評価で使う、学会の定義）
- スカイシャイン線: 線源と検出点を結ぶ線上の遮蔽体（壁）を通らず、壁の上（または屋根・壁の薄い所）を透過して
  大気中で散乱してくる成分。
- 直接線: 線源と検出点を結ぶ線上の遮蔽体を透過してくるすべての放射線（屋根での散乱は含まない）。
- 直達線: スカイシャイン線＋直接線（敷地境界に届く全部）。直接線と紛らわしいので使い方に注意。
- 壁と相互作用せずに届く分は「非散乱線」と呼ぶ（「直達」とは呼ばない）。
- 線量の種類の表記: E(AP)、E(ISO)、H*(10) など。

## 作業の流れ
1. 例題から始める（skyline_list_examples / skyline_get_example）。代表的な線源スペクトルは skyline_get_source_spectrum。
2. skyline_validate で検査する（誤りは行と列つきで返る）。
3. 計算の前に skyline_geometry で形状を確かめる。
4. skyline_run で計算し、skyline_get_result で結果を読む。
`;
