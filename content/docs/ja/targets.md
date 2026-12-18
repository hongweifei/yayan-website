---
title: "ターゲット・クロスコンパイル・ベアメタル"
description: "七つのターゲット、外部関数の ABI と标量类型、ELF・PE・Mach-O の動的インポート、ベアメタルのロード構成と Limine・QEMU、ユーザープログラムとコンパイラ本体のクロスビルド、转译 --目标 を説明します。"
group: "internals"
order: 9
updated: 2026-12-16
---

# ターゲット・クロスコンパイル・ベアメタル

雅言 0.51 開発版の内蔵原生バックエンドは、外部ツールチェーンを呼ばずに七つのターゲット向けの実行ファイルを直接書き出します。`--目标` を省略するか `宿主`/`host` と書くと現在のプラットフォームを選び、`系统-架构` の形で書くとクロスコンパイルになります。裸机は `裸机` または `bare` です。

| ターゲット | アーキテクチャ | システム | 出力形式 |
| --- | --- | --- | --- |
| `windows-x86_64` | x86_64 | windows | PE32+ |
| `windows-aarch64` | aarch64 | windows | PE32+ |
| `linux-x86_64` | x86_64 | linux | ELF64 |
| `linux-aarch64` | aarch64 | linux | ELF64 |
| `macos-x86_64` | x86_64 | macos | Mach-O 64 |
| `macos-arm64` | aarch64 | macos | Mach-O 64 |
| `裸机` | x86_64 | baremetal | ELF64 |

## 外部関数と ABI

外部関数は `由外部提供` で宣言し、本体を持ちません。引数と戻り値に使えるのは `空`、`数值`、`整数`、`长整数`、`地址`、`字节`、`真伪` です。`外部名` はインポートする記号名を指定し、省略すると雅言の関数名をそのまま使います。

```雅言
输出字符由外部提供，接受字符（整数），返回整数，外部名是“putchar”。

结果（整数）为以六十五求输出字符。
输出结果。
```

記号は `库名!符号名` と書けます。これは、PE では DLL 名、Mach-O では動的ライブラリのロードパス、ELF では `DT_NEEDED` のライブラリ名です。中間表示は外部関数宣言の ABI 型を `标量类型` 列挙（`空`、`真伪`、`字节`、`整数`、`长整数`、`数值`、`地址`、`任意`）で保存し、診断用の型名文字列とは区別します。`任意` は言語層の未注釈型で、ABI では機械整数の組として扱います。呼び出し時は引数をネイティブ ABI に従ってスカラーへ開梱し、戻り値を再びボックス化します。

| 呼び出し規約 | 対象 | 整数引数 | 浮動小数点引数 | 注意 |
| --- | --- | --- | --- | --- |
| System V AMD64 | Linux・macOS の x86_64 | 6 個の整数レジスタ | 8 個のベクトルレジスタ | 超えた分はスタック、`al` に使ったベクトルレジスタ数 |
| Microsoft x64 | Windows の x86_64 | 先頭 4 個を位置に応じて整数レジスタまたは XMM0–XMM3 へ | 同左 | 超えた分はスタック、呼び出し側が 32 バイトのシャドウ空間を確保 |
| AAPCS64 | AArch64 | 8 個の整数レジスタ | 8 個のベクトルレジスタ | 超えた分はスタック |

`数值` は IEEE 754 倍精度、`整数` は 32 ビット符号付き、`长整数` は 64 ビット符号付き、`地址` は 64 ビット符号なし、`字节` は 8 ビット符号なし、`真伪` はゼロを偽・非ゼロを真とする整数、`空` は戻り値なしです。

## 形式別のインポート

| 形式 | ライブラリ名の意味 | 空のときの既定 | 呼び出しの仕組み |
| --- | --- | --- | --- |
| PE32+ | DLL 名 | `ucrtbase.dll` | インポート表とインポートアドレス表 |
| Mach-O 64 | 動的ライブラリのロードパス | `libSystem.B.dylib` | GOT、バインドストリーム、スタブ |
| ELF64 | `DT_NEEDED` ライブラリ名 | `libc.so.6` | GOT、GLOB_DAT 再配置、PLT スタブ |

Linux ELF64 は外部の動的インポートを完全に扱います。インポートを持つプログラムには `PT_PHDR`、`PT_INTERP`、RX と RW の二つの `PT_LOAD`、`PT_DYNAMIC`、実行不可の `PT_GNU_STACK` を生成します。x86_64 のインタープリタは `/lib64/ld-linux-x86-64.so.2`、AArch64 は `/lib/ld-linux-aarch64.so.1` です。動的節には文字列表、シンボル表、SysV `DT_HASH`、初出で重複を除いた `DT_NEEDED`、`DT_DEBUG`、`.rela.dyn` の GLOB_DAT 再配置（x86_64 は型 6、AArch64 は型 1025）が入り、インポートごとに GOT スロットと PLT スタブを作ります。`外部导入` は PLT スタブへ、`导入槽` は GOT スロットへ解決されます。PLT スタブは x86_64 が `jmp [rip+disp32]`、AArch64 が ADRP、LDR、BR です。動的実行ファイルは `ET_EXEC` で、GLOB_DAT により即時バインドし、PIE は作りません。外部インポートがなければ静的 `ET_EXEC` になります。

PE ではインポート表を DLL ごとにまとめ、既定の `ucrtbase.dll` を使います。Mach-O ではインポート、GOT、バインドストリーム、スタブを生成し、ARM64 では ad-hoc コード署名を付け、既定の `libSystem.B.dylib` を使います。三形式とも共有シンボル表から関数記号を作り、ELF は `.symtab` などを、PE は COFF シンボル表と文字列表を、Mach-O は `LC_SYMTAB` と `LC_DYSYMTAB` を書きます。

裸机は外部インポートを禁止します。Linux と macOS では、外部名がちょうど `__syscall` の宣言だけはシステムコール命令へ降級し、最初の実引数をシステムコール番号、残りを順に引数として渡します。プラットフォーム適合モジュールはこれを使います。

## ベアメタル

`编译 --目标 裸机` は x86_64 の裸机 ELF64 を直接生成し、外部ツールを必要としません。ロードベースは `0xffffffff80000000` です。入口スタブは x87/SSE を有効にし、CR0 の EM と TS を消して MP を立て、CR4 の OSFXSR と OSXMMEXCPT を立て、`fninit` を実行してからスタックポインタを設定します。書き込み可能な領域には 64 MiB のヒープ（オフセット `0x01000000`、`0xffffffff81000000..0xffffffff85000000`）と 64 KiB のスタック（先頭 `0xffffffff85010000`）が用意されます。`运行库/平台/BareMetal/平台.雅` は標準出力、標準エラー、実行時診断を COM1 シリアル（115200 ボー、8N1）へ書き、QEMU の `isa-debug-exit` の `0x501` ポートで終了状態を伝えます。マニフェストに特別なプラットフォーム設定は要りません。

`构建 --目标 裸机` は常に ELF を作ります。既定は `构建/<名称>.elf` で、`输出` が別パスなら拡張子を `.elf` に置き換えます。Limine と xorriso が使えるときは、ELF と同じ場所に同じ名前の `.iso` も作ります。ISO には `boot/kernel.elf`、`boot/limine/limine.conf`、`boot/limine/limine-bios-cd.bin`、`boot/limine/limine-bios.sys`、`boot/limine/limine-uefi-cd.bin` が入り、`limine bios-install` で BIOS 起動を書き込みます。設定は `protocol: limine` と `kernel_path: boot():/boot/kernel.elf` です。ツールが欠けても ELF のビルドは成功し、不足が提示されます。

`运行 --目标 裸机` と `测试 --目标 裸机` は ISO を QEMU で起動します。引数は `-M q35`、既定 256 MiB のメモリ、`-cdrom`、`-boot d`、`-serial stdio`、`-display none`、`-monitor none`、`-no-reboot`、`isa-debug-exit,iobase=0x501,iosize=0x04` です。シリアルは現在の端末につながれ、終了状態はコマンドの終了コードに戻されます。ツールが足りなければ終了コード 1 とメッセージを返します。

| 環境変数（英語・中国語） | 対象 |
| --- | --- |
| `YAYAN_LIMINE` / `雅言LIMINE` | Limine の実行ファイルまたはそのディレクトリ |
| `YAYAN_XORRISO` / `雅言XORRISO` | xorriso |
| `YAYAN_QEMU` / `雅言QEMU` | `qemu-system-x86_64` |
| `YAYAN_QEMU_MEMORY` / `雅言QEMU内存` | QEMU に与えるメモリ量 |

未設定のとき、Limine は Windows では `C:\BuildTools\limine`、Linux と macOS では `/usr/local/share/limine` を調べたあと `PATH` を探します。xorriso と QEMU は `PATH` のあと、Windows では `C:\BuildTools\xorriso\xorriso.exe` と `C:\Program Files\qemu\qemu-system-x86_64.exe` も調べます。Limine のディレクトリには `limine`（Windows は `limine.exe`）と三つの `.bin`/`.sys` ファイルがそろっている必要があります。

## クロスコンパイルと開発用ツール

利用者のプログラムは、内蔵原生バックエンドが直接クロスコンパイルします。外部ツールは要りません。交差ターゲットの成果物は対応する環境で実行し、`运行` と `测试` は実行せず終了コード 1 を返します。

```sh
雅言 编译 源/主程序.雅 --目标 linux-x86_64 -o 主程序
雅言 编译 源/主程序.雅 --target windows-aarch64 -o 主程序.exe
```

コンパイラ本体を別のプラットフォーム向けに作る開発用ツールは `dub run --config=交叉构建` で、LDC と zig を使います。手順は三つです。

1. 初回に現在の LDC のバージョンのソースをダウンロードし、`构建/交叉/<目标>/源码` に展開します。
2. zig を 外部コンパイラとして druntime と phobos をビルドし、`构建/交叉/<目标>/运行时` に置きます。
3. `ldc2 -mtriple` で `源/核心/**/*.d` と `入口/主程序.d` をコンパイルし、`zig cc` でリンクして `构建/交叉/雅言-<目标><后缀>` を作ります。

対象は `linux-x86_64` と `linux-aarch64` です。オプションは `--ldc`、`--源码`、`--运行时`、`--输出` があります。Windows 向けは MSV外部ツールチェーンが Windows にしかないため対象外で、musl も静的リンク時に `backtrace` 記号が欠けるため未対応です。

```sh
dub run --config=交叉构建 -- --目标 linux-x86_64
dub run --config=打包 -- --目标 linux-x86_64 --可执行 构建/交叉/雅言-linux-x86_64
```

`转译` の既定モードは実行庫もプラットフォーム適合も読み込まないので、`--目标` は効果を持ちません。`--最终` のときだけ、`--目标` が実行庫とプラットフォーム適合モジュールを選びます。規範は中国語規範の[第6章](/ja/docs/spec-06/)、コマンドは[コマンドラインリファレンス](/ja/docs/cli/)を参照してください。
