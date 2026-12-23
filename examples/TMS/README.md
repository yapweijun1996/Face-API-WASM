# Face TMS — 人脸考勤系统示例

一个**纯前端、可离线**的人脸打卡考勤系统（Time Management System），演示
[Face-API-WASM](../../README.md) 在真实场景里能做什么：员工注册人脸 → 走到镜头前
自动识别 → 一键上/下班打卡 → 查看考勤记录与工时 → 导出 CSV。

没有后端、没有服务器、没有网络请求——人脸特征和打卡记录全部留在用户**本机浏览器**里。

> **在线 Demo**：<https://yapweijun1996.github.io/Face-API-WASM/examples/TMS/>

## 演示

> 多人同时打卡演示 GIF（占位）：录屏后导出为 `examples/TMS/docs/multi-clock.gif`，
> 再把下面这行取消注释即可在 README 顶部展示。
>
> <!-- ![多人同时打卡](docs/multi-clock.gif) -->

---

## 功能

| 标签 | 能力 |
|------|------|
| **打卡** | 实时摄像头 **多人同时**识别（detectAllFaces）。用 **IoU 人脸追踪**把每帧人脸框关联到稳定 track，**按位置**（而非按员工 id）维护各自的倒计时 / 活体核验 / 自动打卡——同一员工被两张脸（本人 + 墙上照片 / 双胞胎）同时拍到也互不串状态，且经冷却去重只写一次。识别到员工后**对准保持 ~1.5 秒自动打卡**，无需按钮；成功后从该人脸位置**迸发庆祝粒子** + **语音问候** + 提示音。**AI 视觉活体核验（可选，默认关闭）**= 抓 3-6 张整帧发给本机 LM Studio 的 MiniCPM-V，由大模型判「真人 vs 照片/屏幕/视频」；非认证级 PAD（详见亮点能力）。上班后 30 分钟内不会自动打下班（可点「提前下班打卡」）；下班后 60 秒内不会自动打上班；停留在镜头前的人脸不会自动开始下一轮。超过 16 小时未下班的记录视为「缺下班打卡」：不计工时、下次打卡记为上班，并在记录页和 CSV 标出。跨午夜的班次按上下班配对，工时整段记在上班那天。打卡在同一事务内复核员工仍存在且状态未变，多标签页不会重复记录。 |
| **看板** | 实时仪表盘：当前在岗人数、今日迟到数、今日未到数、员工总数；「今日未到」列表（班次进行中为「还没到」，结束后为「缺勤」）；「当前在岗」列表（头像 + 上班时间）；近 7 天工时柱状图。 |
| **员工** | 输入姓名/部门 → 采集 12 帧人脸完成注册（自动留存一张脸部照片）；列表/打卡/看板显示头像照片；删除员工（同时删除人脸数据和其全部打卡抓拍帧，考勤记录保留供算薪；等待核验的记录转为「失败需人工」）。 |
| **记录** | 考勤流水表 + **状态徽章**（迟到/早退/加班/正常）、当日工时统计、导出 CSV（含 AI 核验结论与理由）。搜索 / 排序 / 分页；**核验快捷筛选条**（待核验 / 需复核 / 失败，可点击过滤）+ **核验完成度汇总**；**HR 事后批量 AI 核验**（进度条 + 预计剩余 + 可中断续跑）、**人工复核**疑似记录、**失败重试 / 自动重试**。详见下方「延迟核验与 HR 复核工作流」。 |

排班规则在「记录」标签下配置（上班/下班时间、迟到宽限）；打卡时按规则自动判定迟到 / 早退 / 加班。下班时间早于上班时间即为夜班（次日下班）；下班状态按该员工上班打卡所属的班次判定。时间不同的员工，可在注册时或「员工 → 编辑」设定自己的上下班时间，其余按公司排班；迟到宽限共用。每周不同的班次在「员工」页的**每周轮班表**设定（某天的班次或休息，可复制上一周），优先于平常时间；日期以上班那天为准，休息日上班算加班。

**缺勤**：有班但没有上班打卡，班次结束后在记录页和 CSV 标为「缺勤」（最近 62 天，不写入数据库）。平常时间只在「工作日」设定的日子计算，轮班表设定的日子一定计算；注册之前和第一条记录之前不算。请假或公共假期：点该条缺勤，选「休息 / 请假」。

## 亮点能力

- 👥 **多人同时打卡**：一次识别画面里所有人脸，**按位置追踪**每个人独立倒计时/活体/打卡，适合上班高峰排队。
- 🎯 **人脸位置追踪（IoU）**：状态绑定到物理人脸位置而非员工 id，双胞胎 / 本人+照片不再共享倒计时。
- 🎉 **打卡成功粒子庆祝**：从人脸位置迸发彩色粒子（上班绿、下班红）。
- 🎥 **实时画面标签 + 自动打卡**：姓名/倒计时环直接叠加在视频上，对准即打卡，免按钮。
- 🛡 **AI 视觉活体核验（可选，默认关闭）**：打卡时抓可配置数量的整帧发给**本机 LM Studio** 的 **MiniCPM-V** 视觉模型，由大模型判「真人在场 vs 伪造（照片/手机或屏幕/打印件/面具）」。设置范围是 **3-6 张**、**0.5-3 秒间隔**，默认 **6 张 / 0.5 秒**；核验方式可选 **全部一起送**、**同一段对话逐张检查** 或 **每张独立检查**。看的是**整帧上下文**——能识破「举着手机播视频」（手、屏幕边框、人脸只占小矩形），这正是小型纹理模型挡不住的。人脸框上方实时显示 `live 0.xx` 置信度。画面只发往 localhost,不出网。
  - 🔎 **被动辅助信号**：VLM 会输出 `attack_type` / `spoof_cues` / `uncertain` 供审计；系统也会用 68 点 landmark 做轻量 3D-vs-平面一致性检查，把可疑平面运动作为 `suspect` 证据。两者都是辅助信号，不是认证级 PAD，也不保证 100% 防伪。
  - 🧾 **规则版本留痕**：VLM 核验结果保存 `verifyVersion`、`verifyReviewMode`、`verifyFrameCount`、`verifyFrameTargetCount`、`verifyFrameIntervalMs`；当防伪 prompt、核验方式或采样设置升级后，批量核验会重跑旧版本/旧方式/旧采样的 `Verified/Review` 记录，避免旧误判长期保留。
  - 📸 **关闭 AI 时仍可补审**：即使防伪功能关闭，打卡也会保存抓拍帧用于记录预览；之后重新开启 AI 后，记录页的「AI 核验未审记录」会补跑这些 `none + 有抓拍帧` 的记录。
  - 🔁 **模型更换后重跑**：记录页提供「重新 AI 核验全部」，会按当前时间范围把所有有抓拍帧的记录重新送给当前 LM Studio 模型，并覆盖旧 AI verdict，适合更换 VLM model 后重新校准历史记录。
  - ⚙️ **前置条件**:本机装 [LM Studio](https://lmstudio.ai/),加载一个视觉模型(如 `minicpm-v-4.6`),开启本地服务器并记下端口;在设置页填 `LM Studio API 地址`(如 `http://127.0.0.1:6501/v1`)与`视觉模型 id`。**LM Studio 不可达时打卡继续但跳过核验(失败放行)**，该记录标为「待核验」（无抓拍帧的标为「失败需人工」），之后的打卡会定期重新检测服务。
  - ⚠️ **诚实边界**:VLM 判别比小模型强,但**仍非认证级 PAD**,也无法保证挡住高水平实时 Deepfake;每次核验耗时取决于图片数量、抓拍间隔和模型推理速度，逐张模式会更慢。请用你自己的真人/照片/屏幕样本验证后再调「真人置信度阈值」(默认 0.5)。高安全场景请接入通过 ISO/IEC 30107-3 PAD 测试的服务端方案。
  - ⛔ **禁止方案**:本项目不采用随机动作挑战（眨眼/微笑/张嘴/左右转头/点头/随机手势）。这类流程会拖慢打卡高峰、增加用户摩擦，且不能可靠阻止预制 replay/deepfake；更强防伪应走被动整帧 VLM、HR 事后核验或认证 PAD SDK/服务。
- 🔊 **语音 + 提示音**：WebAudio 提示音 + SpeechSynthesis 语音问候，随语言切换。
- 📈 **实时看板**：在岗/迟到/工时一目了然。
- 🗓 **排班判定**：迟到 / 早退 / 加班自动标记。

## 延迟核验与 HR 复核工作流（防伪开启时）

为兼顾**高峰期打卡速度**与**防伪**，AI 核验支持两种时机（设置页「核验时机」，默认**先打卡后核验**）：

- **实时核验**：打卡时弹窗、阻塞等 AI（约数秒），当场拦截，但高峰排队会变慢；此模式下不提供跳过等待的手动按钮。
- **先打卡后核验（默认）**：打卡瞬间抓帧存库 → **立即打卡（与关闭防伪一样快）** → 记录标「待核验」，AI 核验交给 HR 事后批量跑。1000 人打卡也不被 AI 拖慢。

抓拍帧存在独立 IndexedDB store（`attendance_frames`，按 recordId），不挂在考勤记录上——保证记录页 / 看板的 `getAllAttendance` 始终轻量。

**记录的核验状态**：`待核验(pending)` → AI 判 `已核验(real)` 或 `需复核(suspect)`；核验失败记 `失败(error)`（可重试），连续失败达上限（默认 3，可配）转 `失败需人工(error_permanent)`；HR 复核通过记 `已复核(reviewed)`。

**HR 在记录页的操作**：

1. **批量核验**「AI 核验未审记录」——遍历 `待核验/失败` 记录逐条送 AI；可选时间范围（全部 / 仅今天 / 近 7 天）；**进度条 + 预计剩余时间**；可随时点「停止」中断，已核验的都已落库，下次从剩余继续（可续跑）。
2. **快捷筛选条 + 完成度汇总**——一排 chip 显示 `待核验 N / 需复核 N / 失败 N`（点击精确过滤）+ 只读 `已核验 / 已复核` 计数；汇总行显示「核验完成度 X% · 已核验 / 待处理 / 需人工」。
3. **人工复核**——点 `需复核` 记录开弹窗看当时抓拍帧 + AI 理由，判真人则「标记已复核无问题」。`失败需人工` 记录可「标记真人」或「删除重拍」（删记录+帧，员工重新打卡）；过滤到该状态时还有**批量「全部标记真人 / 全部删除」**。已删除员工的记录不可「删除重拍」，批量删除也会跳过。
4. **失败重试 / 自动重试**——「重试失败」只重跑 `error` 记录；开启「失败自动重试」后，**LM Studio 健康恢复**即后台自动补跑（边沿触发防风暴；息屏暂停、回前台立即补跑省电）。重试间隔与失败上限均可在设置页配置。

> 这条「先打卡 → 事后批量 AI → 只人工复核 AI 标红的少数」的 human-in-the-loop 流水，把 HR 工作量从「看全部」降到「看疑似」，是把 AI 当**过滤器**而非阻塞**闸门**的用法。

## Backup, restore and photo retention

In the **Records** tab, section **Data** (logic: [`js/tms-backup.js`](js/tms-backup.js)).

- The section shows whether the browser protects the data from automatic clean-up (`navigator.storage.persist`),
  the space used and the last backup. The clock page shows a reminder when there is staff data and no backup, or
  the last one is over 7 days old.
- **Save backup file** writes one `.jsonl` file: staff (face descriptors and photos), attendance, settings and,
  by default, clock-in photos. **The file holds face data in readable form: keep it safe.** Nothing is uploaded.
- **Restore** checks the whole file, shows a preview and only then adds what is missing. It never overwrites or
  deletes. A staff ID that has another name on this device is skipped, with its records. A failed restore changes
  nothing. Settings are restored only onto a device with no staff and no records; the photo retention setting and
  a non-local AI server address are never restored.
- **Keep captured photos** (all by default, or 180 / 90 / 30 days) removes old clock-in photos at start-up and once
  a day. Records stay. Photos still waiting for AI verification or review are kept (with the AI check on, that
  includes records not yet checked).

## 技术要点

- **IndexedDB** (`TMS_DB`)：员工人脸特征（128 维 descriptor）+ 打卡流水，结构化、可增长。
- **localStorage** (`tms_settings`)：匹配阈值、打卡冷却、采集帧数等轻量偏好。
- **PWA**：可「添加到主屏幕」独立运行，离线可用。
  - **应用代码** (`index.html` / `tms-*.js`) 走 **network-first**：在线时永远拿服务器最新版本。
  - **模型 / 库**（约 12MB，几乎不变）走 **cache-first**：首次下载后秒开、可离线。（AI 活体核验走本机 LM Studio，无额外前端资产。）
  - 升级时把 [`sw.js`](sw.js) 里的 `VERSION` 加一 → 页面顶部弹「立即更新」→ 点击后
    `skipWaiting` + 自动 `reload`，**强制运行最新代码**（不会在打卡途中突然刷新）。
- **响应式**：手机/iPad 用底部 Tab 导航 + 单列；≥820px（iPad 横屏 / 桌面）切换为顶部
  Tab + 打卡页两栏布局。`viewport-fit=cover` + `safe-area-inset` 适配刘海屏。
- **复用核心模块**：注册用 `FaceRegistrationManager`，识别用 `FaceMatcher`，
  检测器用 `TinyFaceDetector`（移动端更快）。
- **i18n**：英文 / 简体中文，右上角一键切换，默认跟随浏览器语言（[`js/tms-i18n.js`](js/tms-i18n.js)）。

## 运行

必须用 **HTTPS 或 `localhost`**（浏览器要求安全上下文才能开摄像头 + 注册 Service Worker）。

```bash
# 在仓库根目录
python3 -m http.server 8000
# 打开 http://localhost:8000/examples/TMS/
```

或直接访问上面的在线 Demo。

## 文件结构

```
examples/TMS/
├── index.html              # 单页应用（UI + 响应式样式 + PWA meta）
├── manifest.webmanifest    # PWA 清单
├── sw.js                   # Service Worker（network-first 代码 / cache-first 资源）
├── icon.svg                # 应用图标
├── js/
│   ├── tms-db.js           # IndexedDB（员工/考勤）+ localStorage（设置）
│   ├── tms-backup.js       # Backup, restore (merge), photo retention, Data section (tests: tms-backup.test.js)
│   ├── tms-roster.js       # Weekly roster card on the Staff tab (rules: tms-rules.js)
│   ├── tms-i18n.js         # 轻量 i18n（英文 / 简体中文，默认英文）
│   ├── tms-tracker.js      # 人脸位置追踪（IoU 关联，按位置维护 hold/活体状态）
│   ├── tms-geometry.js     # 被动 68 点 landmark 几何信号（3D-vs-平面一致性启发式）
│   ├── tms-liveness.js     # AI 视觉活体客户端：MiniCPM-V via LM Studio（提示词/解析纯逻辑可 Node 单测）
│   ├── tms-liveness.test.js# 纯逻辑单测（node --test js/tms-liveness.test.js）
│   ├── tms-geometry.test.js# 纯逻辑单测（node --test js/tms-geometry.test.js）
│   ├── tms-modal.js        # 通用弹层（图片查看器等）
│   ├── tms-tabular.js      # 记录表：搜索 / 排序 / 分页 / 渲染
│   └── tms-app.js          # 主逻辑：初始化、摄像头、识别、注册、记录页核验工作流、UI、PWA 更新
└── README.md
```

依赖仓库根目录已有的 `js/lib/`（tf + face-api）、`js/core/`（FaceRegistrationManager、
FaceMatcher）与 `models/`，通过相对路径 `../../` 引用，无需复制。

### 活体核验自测

```bash
node --test examples/TMS/js/tms-liveness.test.js   # VLM 提示词消息体 + verdict 解析稳健性
node --test examples/TMS/js/tms-geometry.test.js   # 被动 landmark 几何信号
```

VLM 客户端的端到端推理（连本机 LM Studio、整帧抓拍 → MiniCPM-V → 解析 JSON 判定）与
浏览器跨源调用（CORS）已用 Node + Chrome DevTools 烟测验证；防伪**实际命中率**需在
真实摄像头 + 照片/屏幕样本上校准「真人置信度阈值」。

## 隐私

所有人脸特征与打卡数据只存于浏览器本地（IndexedDB / localStorage），不上传任何服务器。
清除浏览器数据即可彻底删除。
