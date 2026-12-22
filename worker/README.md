# 달력퀴즈 문장 첨삭 서버 설정하기

학생이 "✨ 바로 첨삭 받기"를 누르면 앱이 이 서버로 문장을 보내고, 서버가 Claude에게 첨삭을 받아 돌려줘요.
API 키는 이 서버에만 있고 웹페이지(GitHub)에는 들어가지 않아요.

필요한 것: Anthropic 콘솔 계정(API 키), Cloudflare 계정(무료). 둘 다 선생님이 직접 만들어야 해요.

## 1. Anthropic API 키 만들기

1. https://console.anthropic.com 에 가입/로그인
2. Billing(결제)에서 크레딧 충전 (처음엔 소액이면 충분해요)
3. **월 사용 한도(spend limit)를 정해 두세요.** 예: 월 5달러. 혹시 주소가 새도 이 금액을 못 넘어요.
4. API Keys → Create Key → 키를 복사 (이 키는 다른 사람에게 말하거나 채팅에 붙이지 마세요)

## 2. Cloudflare에 서버 올리기 (대시보드에서, 코딩 없이)

1. https://dash.cloudflare.com 가입/로그인
2. **Storage & Databases → KV → Create** 로 저장소를 하나 만들어요. 이름은 `quiz-rate` 아무거나.
3. **Workers & Pages → Create → Create Worker** → 이름은 `clash-check` 로 하고 Deploy
4. **Edit code** 를 눌러서, 안에 있는 코드를 모두 지우고 이 폴더의 `index.js` 내용을 통째로 붙여넣은 뒤 Deploy
5. 워커의 **Settings → Bindings → Add → KV namespace**
   - Variable name: `RATE` (대문자 그대로)
   - KV namespace: 2번에서 만든 `quiz-rate`
6. **Settings → Variables and Secrets → Add**
   - 종류 **Secret**, 이름 `ANTHROPIC_API_KEY`, 값: 1번에서 복사한 키
   - (선택) 종류 Text, 이름 `ALLOWED_ORIGIN`, 값: `https://topiapennypenny-gif.github.io`
     (이미 기본값이라 안 넣어도 돼요. 주소가 다르면 이걸로 바꿔요)
   - (선택) 종류 Text, `DAILY_LIMIT` = 기기 1대당 하루 첨삭 횟수 (기본 5)
   - (선택) 종류 Text, `GLOBAL_LIMIT` = 전체 하루 횟수 (기본 200), `IP_LIMIT` = 같은 와이파이 하루 횟수 (기본 60)
   - (선택) 종류 Text, `MODEL` = 쓸 모델 (기본 `claude-sonnet-5-5`. 더 싸게 하려면 `claude-haiku-5-5`)
7. 워커 주소를 복사해요. `https://clash-check.내이름.workers.dev` 같은 모양이에요.

## 3. 앱에 주소 연결하기

`clash/index.html` 안의 `var AI_URL='';` 의 따옴표 사이에 2-7번 주소를 넣으면 끝이에요.
(Claude에게 "첨삭 서버 주소는 ○○○야, 연결해 줘"라고 말해도 돼요.)
주소가 비어 있으면 "바로 첨삭 받기" 버튼이 안 보이고, 예전처럼 복사 → Claude 붙여넣기 방식이 그대로 돼요.

## 비용과 안전장치

- 문장 10개 첨삭 1번에 Sonnet 기준 약 50원, Haiku 기준 2~3원 정도예요.
- 기기 1대당 하루 5번, 같은 와이파이 60번, 전체 200번까지만 돼요 (한국시간 자정에 새로 시작).
- 위 숫자와 Anthropic 콘솔의 월 한도, 이 두 가지가 안전장치예요.
- 학생 이름 등은 보내지 않고 영어 문장과 단어 뜻만 보내요.
