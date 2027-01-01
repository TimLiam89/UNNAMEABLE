# UNNAMEABLE

[基礎規則 v0.4](UNNAMEABLE-rules-v0.4.md) ｜ [v0.5 測試版變更與交叉對戰報告](reports/v0.5/分析報告.md)

Windows 雙擊 start-dev.cmd 會啟動 Vite 並開啟瀏覽器。保留終端機視窗，按 Ctrl+C 停止。若找不到 npm，重新開啟終端機，或將 C:\Program Files\nodejs 加入目前工作階段的 PATH。

在專案根目錄執行以下指令。已用 Node.js 26.15.1 與 npm 11.21.3 驗證。

- `npm.cmd ci` 在新環境依鎖定檔安裝套件
- `npm.cmd run dev` 啟動本機開發伺服器
- `npm.cmd test` 執行 tests 裡的 Vitest 案例
- `npm.cmd run build` 檢查型別並輸出至 dist

src/engine 放獨立規則，src/data 放卡牌資料，src/components 放 React 介面。單人模式包含原版與深潮密儀共 32 種卡。自動化測試涵蓋 T01～T19 和多組交鋒範例。

## 引擎使用方式

每次交鋒建立一個 Encounter，傳入主動方、防守方及進攻卡清單。引擎直接更新玩家狀態，每張場上卡須用不同物件。依 stage 執行 pair、compensate（不代償時省略參數）、play 或 pass、resolveNext、finish。沒有進攻時自動略過配對與代償。finish 回傳的 losses 和 changes 只包括最後一批，代償已提前扣除。完整範例見 tests/encounter.test.ts。

## 完整對局

執行 `npm.cmd test -- tests/match.test.ts` 重現對局。參考 [測試設定及完整操作](tests/match.test.ts) 與 [Match 引擎](src/engine/match.ts)。

- 建立 Match 時提供兩副 40 張牌組、接觸者、共用低語與測試裁定。fixed 以陣列首張為牌頂，shuffle 會洗牌。兩位玩家的座位固定為 0、1，actor 是主動座位。winner 為 null 時仍在對局中，0 代表座位 0 獲勝，draw 代表平手。
- 開局可依設定呼叫 redraw，接著依序呼叫 wake、draw、play 或 ritual、declare。沒有進攻也要 declare([])。交鋒依 stage 執行 pair、compensate、react 或 pass、resolve、finish。priority 使用固定座位。finish 會執行回合末與清理效果，end 接收從 0 起算的棄牌位置，再以 whisper 結算低語與交棒。終局後停止操作。
- history 保留回合、主動座位、階段、操作、雙方 SIN 及甦醒值。效果函式接收的玩家順序固定為主動方、非主動方。hooks 由呼叫端依序提供，尚無通用觸發排序。擴充儀式在己方清醒階段依入場順序倒數並自動完成。滿場禁止再放置，未提供主動撤離。

### 測試裁定與資料

正式卡池 12 種最多組 36 張。測試另加入測試事件與測試儀式，低語使用無效果或指定損失的測試資料。未改動正式卡池。預設測試不換牌、後攻起始認知 0、額外認知可超上限、空抽損失 3 SIN、低語用完回收、自省於宣告時恢復、古神損失同批結算。上述選項由 Settings 明確傳入，並非正式裁定。測試事件允許支付至 0 並立即落敗。

自省可選 declare 或 afterCombat，古神扣血選 combined 或 separate。參戰卡離場時須明確提供 missingBlocker（direct 或 cancel）或 missingAttacker（cancel），否則停止結算並報錯。100 組洗牌測試採簡單策略，每回合最多打出一張可負擔的單位，全部可進攻者出擊，依序安定，不使用代償、反應或自省。此測試用於檢查流程與卡牌總數，不衡量平衡性。

## 深潮密儀

在「牌組編輯」上方切換出戰牌組。主選單可指定電腦使用阿卡姆檔案或深潮密儀 0.5，並選擇進攻型、防守型或控制型。展示版保留舊配牌，卡牌數值同步更新。執行 `node scripts/cross.mjs` 可重建 reports/v0.5 的兩版交叉測試 CSV。

編輯時先減少原卡，再加入其他卡。填入不同的名稱後按「另存新牌組」建立副本，按「儲存牌組」更新當前牌組。切換出戰牌組會自動保存選擇。至少保留一副。存檔保存在目前瀏覽器同一來源的 localStorage，使用相同主機名和連接埠才能讀取。首次讀取會沿用有效的 v1 舊牌組與接觸者，寫入時使用 v2 並保留舊資料。
