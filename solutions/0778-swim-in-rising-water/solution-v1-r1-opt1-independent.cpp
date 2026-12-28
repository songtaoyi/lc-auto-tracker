class Solution {
public:
    int swimInWater(vector<vector<int>>& grid) {
        if (grid.size() == 1)
            return grid[0][0];
        vector<vector<bool>> alreadyInPq(grid.size(),
                                         vector<bool>(grid.size(), false));
        alreadyInPq[0][0] = true;
        int ans = -1;
        priority_queue<vector<int>, vector<vector<int>>, greater<>> pq;
        int curr = grid[0][0];
        dfs(0, 0, alreadyInPq, grid, pq, ans, curr);
        // cout << "pq.size(): " << pq.size() << endl;
        while (!pq.empty() && ans == -1) {
            auto nextVisited = pq.top();
            // cout << "pop:" << nextVisited[0] << " " << nextVisited[1] << " "
            //      << nextVisited[2] << endl;
            curr = nextVisited[0];
            // cout << "Update curr: " << curr << endl;
            if (nextVisited[1] == grid.size() - 1 &&
                nextVisited[2] == grid.size() - 1) {
                ans = curr;
                return ans;
            }
            pq.pop();
            dfs(nextVisited[1], nextVisited[2], alreadyInPq, grid, pq,
                ans, curr);
        }
        return ans;
    }

private:
    static constexpr int dir[4][2] = {{0, 1}, {1, 0}, {-1, 0}, {0, -1}};
    void dfs(int row, int col, vector<vector<bool>>& alreadyInPq,
             const vector<vector<int>>& grid,
             priority_queue<vector<int>, vector<vector<int>>, greater<>>& pq,
             int& ans, int& curr) {
        for (auto newCell : dir) {
            int r = row + newCell[0];
            int c = col + newCell[1];
            if (r >= 0 && r < grid.size() && c >= 0 && c < grid.size() &&
                alreadyInPq[r][c] == false) { // visited[r][c] == false &&
                // cout << "now on " << r << " " << c << endl;
                if (grid[r][c] <= curr) {
                    alreadyInPq[r][c] = true;
                    if (r == grid.size() - 1 && c == grid.size() - 1) {
                        ans = curr;
                        return;
                    }
                    dfs(r, c, alreadyInPq, grid, pq, ans, curr);
                } else if (alreadyInPq[r][c] == false) {
                    alreadyInPq[r][c] = true;
                    pq.push({grid[r][c], r, c});
                }
                alreadyInPq[r][c] = true;
            }
        }
    }
};