class Solution {
public:
    int largestRectangleArea(vector<int>& heights) {
        int size = static_cast<int>(heights.size());
        vector<int> leftBoarderIndex(size);
        stack<int> helpStack;
        for (int i = 0; i < size; ++i) {
            while (!helpStack.empty() &&
                   heights[helpStack.top()] >= heights[i]) {
                helpStack.pop();
            }
            if (helpStack.empty())
                leftBoarderIndex[i] = -1;
            else
                leftBoarderIndex[i] = helpStack.top();
            helpStack.push(i);
        }

        while (!helpStack.empty()) {
            helpStack.pop();
        }
        int maxRectangle = 0;
        for (int i = size - 1; i >= 0; --i) {
            while (!helpStack.empty() &&
                   heights[helpStack.top()] >= heights[i]) {
                helpStack.pop();
            }
            int rightBoarderIdx, currentSize;
            if (helpStack.empty()) {
                rightBoarderIdx = size;
            } else {
                rightBoarderIdx = helpStack.top();
            }
            currentSize =
                (rightBoarderIdx - leftBoarderIndex[i] - 1) * heights[i];
            if (currentSize > maxRectangle)
                maxRectangle = currentSize;
            helpStack.push(i);
        }
        return maxRectangle;
    }
};