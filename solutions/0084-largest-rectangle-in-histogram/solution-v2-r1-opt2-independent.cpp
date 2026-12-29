class Solution {
public:
    int largestRectangleArea(vector<int>& heights) {
        int size = static_cast<int>(heights.size());
        vector<int> leftBoarderIndex(size);
        stack<int> helpStack;

        for (int i = 0; i < size; ++i) {
            while (!helpStack.empty() && heights[helpStack.top()] >= heights[i]) helpStack.pop();
            leftBoarderIndex[i] = helpStack.empty() ? -1 : helpStack.top();
            helpStack.push(i);
        }

        helpStack = stack<int>();
        int maxRectangle = 0;

        for (int i = size - 1; i >= 0; --i) {
            while (!helpStack.empty() && heights[helpStack.top()] >= heights[i]) helpStack.pop();
            int right = helpStack.empty() ? size : helpStack.top();
            maxRectangle = max(maxRectangle, (right - leftBoarderIndex[i] - 1) * heights[i]);
            helpStack.push(i);
        }
        return maxRectangle;
    }
};