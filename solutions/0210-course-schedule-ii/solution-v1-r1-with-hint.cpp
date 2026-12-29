class Solution {
public:
    // 有向图判连通度？
    // 并查集 判别环？
    vector<int> findOrder(int numCourses, vector<vector<int>>& prerequisites) {
        vector<vector<bool>> adj(numCourses, vector<bool>(numCourses, false));
        for (int i = 0; i < numCourses; ++i) {
            adj[i][i] = true;
        }
        for (auto rule : prerequisites) {
            adj[rule[0]][rule[1]] = true;
            adj[rule[0]][rule[0]] = false;
        }

        vector<int> inDegree(numCourses, 0);
        // vector<bool> alreadyTook(numCourses, false);
        for (int i = 0; i < numCourses; ++i) {
            int iInDegree = 0;
            for (int j = 0; j < numCourses; ++j) {
                if (i != j && adj[i][j])
                    ++inDegree[i];
            }
        }

        // for(int i=0; i<numCourses; ++i){
        //     cout<<i<<" inDgree "<<inDegree[i]<<endl;
        // }

        vector<int> ans;
        queue<int> noDependencies;
        for (int i = 0; i < numCourses; ++i) {
            if (adj[i][i]) {
                // cout<<"noDependencies push "<<i<<endl;
                ans.push_back(i);
                noDependencies.push(i);
                // alreadyTook[i] = true;
            }
        }
        // cout<<"noDependencies size"<<noDependencies.size()<<endl;

        while (!noDependencies.empty()) {
            int courseId = noDependencies.front();
            noDependencies.pop();
            // cout<<"courseId "<<courseId<<endl;
            for (int i = 0; i < numCourses; ++i) {
                if (adj[i][courseId]) {
                    --inDegree[i];
                    if (inDegree[i] == 0) {
                        // cout<<": noDependencies *** "<<i<<endl;
                        noDependencies.push(i);
                        // alreadyTook[i] = true;
                        ans.push_back(i);
                    }
                }
            }
        }
        // for (auto ele : ans) {
        //     cout << ele << endl;
        // }
        if (ans.size() == numCourses)
            return ans;
        else
            return {};
    }
};