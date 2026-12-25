/**
 * 站点信息都在这里改。
 * 改完保存，dev 模式会自动刷新；部署时重新 push 即可。
 */
export const site = {
  /** 浏览器标签和页头显示的站名 */
  title: '茴香地',
  /** 页头的小字副标题 */
  latinTitle: 'A QUIET CORNER',
  /** 用于 SEO / 社交分享的简介 */
  description: '茴香地 —— 把茴香价格打下来。',
  /** 首页主标题下面的一句话 */
  tagline: '留存我来过的痕迹。',
  /** 首页的一段自我介绍，可以换行 */
  intro: '这个人喜欢吃茴香馅饺子\n每天无所事事，经常随风飘荡。',
  /** 首页右侧手记卡片上的那句话 */
  heroNote: '写下来，是为了让日子有迹可循。',
  /** HTML 里的作者署名（也可以填你的笔名） */
  author: '茴香爱好者',
  /** 页脚的一句话 */
  footerLine: '写下来，是为了让日子有迹可循。',
  /** 关于页的正文，每一段是一段话 */
  about: [
    '你好，欢迎来到茴香地。',
    '这里是我的一个小角落：一边记录平常日子——一顿饭、一次散步、一本读完的书；一边安放我写下的故事。',
    '如果你刚好路过，可以随意逛逛。有什么想说的，欢迎去留言板坐一坐。',
  ],
  /**
   * 社交链接。填好后会出现在「关于」页。
   * 示例：
   *   { label: 'X', href: 'https://x.com/your-handle' },
   *   { label: '微博', href: 'https://weibo.com/your-handle' },
   *   { label: 'AO3', href: 'https://archiveofourown.org/users/your-pseud' },
   */
  socials: [
    { label: 'X', href: 'https://x.com/fennel_0626' },
    { label: '微博', href: 'https://weibo.com/u/4019708034' },
  ],
  /** 页脚显示的起始年份 */
  startYear: 2026,
};

export const navigation = [
  { href: '/', label: '首页' },
  { href: '/life/', label: '生活' },
  { href: '/fanfic/', label: '同人' },
  { href: '/about/', label: '关于' },
  { href: '/guestbook/', label: '留言板' },
];
