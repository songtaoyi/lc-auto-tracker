class Solution {
   public:
    void islandsAndTreasure(vector<vector<int>>& grid) {
        vector<vector<bool>> visited(grid.size(), vector<bool>(grid[0].size(), false));
        queue<vector<int>> q;

        for (int i = 0; i < grid.size(); ++i) {
            for (int j = 0; j < grid[0].size(); ++j) {
                if (grid[i][j] == 0) {
                    q.push({i, j, 0});
                    visited[i][j] = true;
                }
            }
        }

        while (!q.empty()) {
            auto node = q.front();
            q.pop();
            int dist = node[2];
            int c = node[1];
            int r = node[0];
            

            for (auto& [rd, cd] : DIRS) {
                int nr = r + rd, nc = c + cd;
                
                if (nr >= 0 && nr < grid.size() && nc >= 0 && nc < grid[0].size() &&
                    grid[nr][nc] != -1 && !visited[nr][nc]) {
                    visited[nr][nc] = true;
                    if (grid[nr][nc] == INT_MAX) {
                        grid[nr][nc] = dist + 1;
                        
                        
                        q.push({nr, nc, dist + 1});
                    }
                }
            }
        }
    }

   private:
    static constexpr int DIRS[4][2] = {{-1, 0}, {0, -1}, {1, 0}, {0, 1}};
};
