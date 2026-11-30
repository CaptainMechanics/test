// 保留旧导入路径；无需加载原系统的加密依赖。
export const generateUUID = () => crypto.randomUUID();
