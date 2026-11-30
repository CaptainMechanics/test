// 导入获取汉字拼音首字母的函数
import { getFirstLetterList } from './pinyin_getFirstLetterList.js';

// 判断字符串是否全是中文
function isAllChinese(str: string) {
  return /^[\u4E00-\u9FA5]+$/.test(str);
}

// 判断字符是否为中文
function isChinese(char: string) {
  return /^[\u4E00-\u9FA5]$/.test(char);
}

export const mixSort = (a: any, b: any) => {
  // 数字排在字符串前面
  if (typeof a === 'number' && typeof b === 'string') {
    return -1;
  }

  if (typeof a === 'string' && typeof b === 'number') {
    return 1;
  }

  // 当存在非数字时
  if (isNaN(a) || isNaN(b)) {
    // 全汉字的排在非全汉字的后面
    if (isAllChinese(a) && !isAllChinese(b)) {
      return 1;
    }

    if (!isAllChinese(a) && isAllChinese(b)) {
      return -1;
    }

    // 存在非数字的数据时，都转为字符串进行比较
    a = a.toString();
    b = b.toString();

    let result = 0;

    // 依次比较两个字符串的各项字符
    for (let index = 0; index < (a.length - b.length ? b.length : a.length); index++) {
      // 汉字排在非汉字的后面
      if (!isChinese(a[index]) && isChinese(b[index])) {
        result = -1;
      }

      if (isChinese(a[index]) && !isChinese(b[index])) {
        result = 1;
      }

      // 若两个汉字进行比较，则比较他们的拼音首字母
      if (isChinese(a[index]) && isChinese(b[index])) {
        let pinyinA = getFirstLetterList(a[index]).toString();
        let pinyinB = getFirstLetterList(b[index]).toString();

        result = pinyinA.localeCompare(pinyinB, 'zh-Hans-CN', { sensitivity: 'accent' });
      }

      // 若已经比较出结果，则跳出循环，不再继续比较剩余字符
      if (result !== 0) {
        break;
      }
    }

    // 只要有一个无法转换为数字——转换为字符串进行比较——先按字符排序，然后按照数字排序
    return (
      result || a.toString().localeCompare(b.toString(), 'zh-Hans-CN', { sensitivity: 'accent' })
    );
  } else {
    // 都能转换为数字——转换为数字进行比较——从小到大排序
    return Number(a) - Number(b);
  }
};
