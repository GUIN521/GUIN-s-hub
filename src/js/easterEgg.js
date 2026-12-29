const EGG_FLAG = '__guinsoo_egg_loaded__';

if (!window[EGG_FLAG]) {
  window[EGG_FLAG] = true;

  const badgeLeft =
    'background:#1e293b;color:#f8fafc;padding:3px 8px;border-radius:4px 0 0 4px;font-weight:bold;';
  const badgeRight =
    'background:#0ea5e9;color:#ffffff;padding:3px 8px;border-radius:0 4px 4px 0;font-weight:bold;';
  const noteStyle = 'color:#94a3b8;font-size:12px;line-height:1.6;';

  console.log('%cGuinsoo%c losseaist.cn ', badgeLeft, badgeRight);
  console.log('%c海的那边是什么？', noteStyle);

  window.sea = () => {
    const clue = '5rW355qE6YKj6L655piv5LiL5LiA5LiqIDIwMCBPSw==';
    const decoded = new TextDecoder().decode(
      Uint8Array.from(atob(clue), (c) => c.charCodeAt(0))
    );

    console.log(
      '%c> 已解码 /humans.txt 中的暗号：%c' + decoded,
      'color:#94a3b8;',
      'color:#22c55e;font-weight:bold;'
    );
    console.log(
      '%c> 恭喜获得：flag{humans_are_still_here_losseaist}',
      'color:#f59e0b;font-weight:bold;'
    );
    return 'Thanks for stopping by, fellow human.';
  };
}