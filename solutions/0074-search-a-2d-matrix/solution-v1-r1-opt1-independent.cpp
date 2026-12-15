class Solution {
public:
    bool searchMatrix(vector<vector<int>>& matrix, int target) {
        int rows = static_cast<int>(matrix.size());
        int cols = static_cast<int>(matrix[0].size());

        int left = 0;
        int right = rows * cols - 1;
        int mid;

        while (left <= right) {
            mid = left + (right - left) / 2;
            int r = mid / cols;
            int c = mid % cols;
            if (matrix[r][c] < target) {
                left = mid + 1;
            } else if (matrix[r][c] > target) {
                right = mid - 1;
            } else
                return true;
        }
        return false;
    }
};