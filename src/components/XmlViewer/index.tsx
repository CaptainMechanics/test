import React from 'react';
import XMLViewer from 'react-xml-viewer';
import './style.less';

/**
 * https://www.npmjs.com/package/react-xml-viewer 参考文献
 */
interface MainProps {
  xmlData: string;
  indentSize?: number; //缩进
  collapsible?: boolean; //是否可展开
}

const XmlViewer: React.FC<MainProps> = (props: any) => {
  const { xmlData = '', collapsible = false, indentSize = 2 } = props;

  const handleKeyDown = (e: any) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLocaleLowerCase() === 'a') {
      e.preventDefault(); // 阻止默认的全选行为（选择整个页面）

      // 创建选择范围
      const range = document.createRange();
      range.selectNodeContents(e.target);

      // 清除当前选择并添加新范围
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  };

  return (
    <>
      <div
        onClick={(e) => (e.target as any).focus()}
        tabIndex={0}
        onBlur={() => window.getSelection()?.removeAllRanges()}
        onKeyDown={handleKeyDown}
      >
        <XMLViewer xml={xmlData} collapsible={collapsible} indentSize={indentSize} />
      </div>
    </>
  );
};

export default XmlViewer;
