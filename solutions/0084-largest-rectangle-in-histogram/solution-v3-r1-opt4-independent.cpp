class Solution {
public:
    int largestRectangleArea(vector<int>& heights) {
        int size = static_cast<int>(heights.size());
        // 单调递增栈（存下标）：
        // 栈里放的都是“右边还没遇到更矮柱子（右壁）”、还在向右延伸的柱子。
        // 从栈底到栈顶，对应的柱子高度严格递增。
        stack<int> helpStack;
        int maxRectangle = 0;

        // 遍历到 i == size（多跑一轮），相当于在数组最末尾补一根高度为 0 的“虚拟右壁”。
        // 因为题目中柱子高度 >= 0，这根 0 高度的哨兵能强制把栈里所有剩余柱子全部弹出来结算掉。
        for (int i = 0; i <= size; ++i) {
            int curHeight = (i == size) ? 0 : heights[i];

            // 只要栈顶柱子的高度 >= 当前柱子高度，说明栈顶柱子“撞上了右壁 i”，
            // 它再也无法向右延伸了，现在立刻弹出并结算以它为高的最大矩形面积。
            while (!helpStack.empty() && heights[helpStack.top()] >= curHeight) {
                int h = heights[helpStack.top()]; // 当前结算矩形的高度
                helpStack.pop();

                // 确定左壁：
                // 弹出 h 后，下面露出来的新的栈顶，一定是它左边第一根比它矮的柱子（左壁）。
                // 如果弹出后栈空了，说明左边没有任何柱子比 h 矮，可以一直延伸到最左端，左壁记为 -1。
                int left = helpStack.empty() ? -1 : helpStack.top();

                // 计算宽度：
                // 左壁 left 和右壁 i 本身都不能算进矩形里（开区间 (left, i)）。
                // 真正能用的是闭区间 [left + 1, i - 1]，包含的柱子个数为：
                // (i - 1) - (left + 1) + 1 = i - left - 1
                int width = i - left - 1;

                maxRectangle = max(maxRectangle, h * width);
            }

            // 当前柱子还没撞上右壁，压入栈中，等待后面遇到更矮的柱子时再结算
            // （注意：若遇到等高柱子，前一根虽被提前弹出，但真正能覆盖全部等高柱子的最大宽度
            // 会在最右边那根等高柱子出栈时被算出来，因此不影响最终最大值）
            helpStack.push(i);
        }
        return maxRectangle;
    }
};
