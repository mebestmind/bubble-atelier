# 비눗방울 아틀리에

손가락 핀치(엄지와 검지를 맞대기)로 카메라 화면 위 비눗방울을 터뜨리는 AR 웹 게임입니다. MediaPipe Hands로 손을 인식합니다.

- 플레이: https://mebestmind.github.io/bubble-atelier/
- 폰 설치: 아이폰은 Safari → 공유 → 「홈 화면에 추가」, 안드로이드는 Chrome → ⋮ → 「앱 설치」
- 처음 한 번 연 뒤에는 오프라인에서도 실행됩니다(PWA).

## 로컬 실행

```bash
npm install --legacy-peer-deps
npm run dev
```

## 배포 (자동, GitHub Actions → GitHub Pages)

`main` 브랜치에 push하면 자동으로 배포됩니다. 1~2분 뒤 플레이 주소에 반영됩니다.

```bash
git add .
git commit -m "변경 내용"
git push
```

- 진행 상황: GitHub 저장소의 **Actions** 탭 (`.github/workflows/deploy.yml`)
- 타입 검사(`npm run lint`)나 빌드가 실패하면 배포되지 않고, 기존 사이트가 그대로 유지됩니다.
- 비상용 수동 배포: `npm run deploy:manual` (gh-pages 배포 기록을 지우고 새로 올리므로 평소에는 쓰지 않음)
