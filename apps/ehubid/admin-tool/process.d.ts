// Mã lõi dùng chung có đọc thuộc tính này của Electron; ở đây nó luôn trống.
declare namespace NodeJS {
  interface Process {
    resourcesPath?: string;
  }
}
