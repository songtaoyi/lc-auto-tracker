struct Bar {
    int h, idx, level;
};

class Solution {
public:
    int trap(vector<int>& height) {
        int ans = 0;
        vector<Bar> num;
        num.reserve(height.size());
        // height, index, currentExistingPoolLevel;
        //  单调递减栈
        int currLevel = 0;
        vector<Bar> pool;
        for (int i = 0; i < height.size(); ++i) {
            if (num.empty()) {
                num.push_back(Bar{height[i], i, 0});
            } else if (num.back().h >= height[i]) {
                num.push_back(Bar{height[i], i, 0});
            } else {

                pool.push_back(Bar{height[i], i, 0});

                while (!num.empty() && num.back().h <= height[i]) {
                    pool.push_back(num.back());
                    num.pop_back();
                }

                if (!num.empty())
                    pool.push_back({height[i], num.back().idx, num.back().level});

                num.push_back({height[i], i, pool[pool.size() - 1].h});

                auto temp = calcPoolSize(pool);
                ans += temp;
                pool.clear();
            }
        }

        return ans;
    }

private:
    // height, index, currentExistingPoolLevel
    int calcPoolSize(vector<Bar>& pool) {
        int currentExistingPoolLevel = 0;
        int height = pool[pool.size() - 1].h;
        int ans = 0;
        int preIndex = pool[0].idx;
        int prevExist = pool[0].level;
        pool[pool.size() - 1].level = 0;
        for (const auto& unit : pool) {
            currentExistingPoolLevel = prevExist;

            if (preIndex > unit.idx + 1) {

                ans += max(height - currentExistingPoolLevel, 0) *
                           (preIndex - unit.idx - 1) +
                       max(height - max(unit.h, unit.level), 0);
            } else {
                ans += max(height - max(unit.h, unit.level), 0);
            }
            preIndex = unit.idx;
            prevExist = unit.level;
        }
        return ans;
    }
};