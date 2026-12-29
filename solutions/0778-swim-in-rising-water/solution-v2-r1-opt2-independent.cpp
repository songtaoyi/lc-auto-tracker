class Solution {
public:
    int swimInWater(vector<vector<int>>& grid) {
        if (grid.size() == 1)
            return grid[0][0];
        vector<vector<bool>> alreadyInPq(grid.size(),
                                         vector<bool>(grid.size(), false));
        alreadyInPq[0][0] = true;
        priority_queue<array<int, 3>, vector<array<int, 3>>, greater<>> pq;
        int curr = grid[0][0];
        if (dfs(0, 0, alreadyInPq, grid, pq, curr))
            return curr;
        while (!pq.empty()) {
            auto [h, r, c] = pq.top();
            pq.pop();
            curr = max(curr, h);
            if (r == grid.size() - 1 && c == grid.size() - 1 ||
                dfs(r, c, alreadyInPq, grid, pq, curr)) {
                return curr;
            }
        }
        return curr;
    }

private:
    static constexpr int dir[4][2] = {{0, 1}, {1, 0}, {-1, 0}, {0, -1}};
    bool
    dfs(int row, int col, vector<vector<bool>>& alreadyInPq,
        const vector<vector<int>>& grid,
        priority_queue<array<int, 3>, vector<array<int, 3>>, greater<>>& pq,
        int& curr) {
        for (auto& [dr,dc] : dir) {
            int r = row + dr;
            int c = col + dc;
            if (r >= 0 && r < grid.size() && c >= 0 && c < grid.size() &&
                alreadyInPq[r][c] == false) {
                alreadyInPq[r][c] = true;
                if (grid[r][c] <= curr) {
                    if (r == grid.size() - 1 && c == grid.size() - 1 || dfs(r, c, alreadyInPq, grid, pq, curr)) {
                        return true;
                    }
                } else {
                    pq.push({grid[r][c], r, c});
                }
            }
        }
        return false;
    }
};